import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { cargarDominio, coberturaRiesgos, compararCorridas, mapaNorma, TAXONOMIA, type Dominio, type Seguimiento } from "@vf/core";
import { cargarRequisitos } from "@vf/marco";
import { ingerirPdf, cajasDeRango, ErrorSinTexto, type DocumentoIngerido } from "@vf/ingesta";
import { verificarCita } from "@vf/verificador";
import { excelMatriz, wordInforme, SinAprobados, type ContextoX } from "@vf/exportes";
import { ejecutar, MODELOS, type Llamador } from "@vf/agentes";
import { consolidar } from "@vf/comparador";
import { entradasPaquete } from "./paquete.js";
import { zip } from "./zip.js";
import { readdirSync, existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export interface OpcionesApp {
  /** Base para rutas relativas (dominios, normas, fixtures). Por defecto, el directorio actual. */
  raiz?: string;
  dirDominios?: string;
  dirCorridas?: string;
  dirWeb?: string | null;
  /** Si se define, toda /api (salvo salud y acceso) exige este token. Obligatorio fuera de localhost. */
  token?: string | null;
  /** Llamador de modelos. Sin él, «Ejecutar agentes» responde que no hay endpoint autorizado configurado. */
  llamador?: Llamador | null;
}

const Revision = z.object({
  clave: z.string().min(1).max(80),
  estado: z.enum(["aprobado", "rechazado", "pendiente"]),
  nota: z.string().max(2000).default(""),
});

const Importacion = z.object({
  archivos: z.array(z.object({
    nombre: z.string().regex(/^salida-[A-Za-z0-9._-]{1,60}\.json$/, "nombre esperado: salida-<grupo>.json"),
    contenido: z.unknown(),
  })).min(1).max(50),
});

const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "documento";
const docIdDe = (sha: string | null) => (sha ? `doc-${sha.slice(0, 12)}` : null);

/**
 * API de la plataforma. Solo sirve archivos registrados (marcos de dominio y documentos de corridas):
 * nunca rutas arbitrarias.
 */
export function crearApp(op: OpcionesApp = {}) {
  const raiz = resolve(op.raiz ?? ".");
  const abs = (p: string) => (isAbsolute(p) ? p : join(raiz, p));
  const dirDominios = abs(op.dirDominios ?? "dominios");
  const dirCorridas = abs(op.dirCorridas ?? "data/corridas");
  const token = op.token ?? null;
  const app = Fastify({ logger: false, bodyLimit: 60 * 1024 * 1024 });
  app.addContentTypeParser("application/pdf", { parseAs: "buffer" }, (_r, body, done) => done(null, body));

  // ── Acceso con token (modo servidor / PWA remota) ─────────────────────────
  const igual = (a: string) => {
    if (!token) return true;
    const x = createHash("sha256").update(a).digest(), y = createHash("sha256").update(token).digest();
    return timingSafeEqual(x, y);
  };
  const tokenDe = (req: FastifyRequest) => {
    const h = req.headers.authorization;
    if (h?.startsWith("Bearer ")) return h.slice(7);
    const c = (req.headers.cookie ?? "").split(/;\s*/).find((x) => x.startsWith("valida_token="));
    return c ? decodeURIComponent(c.slice(13)) : "";
  };
  const intentos = new Map<string, { n: number; desde: number }>();
  if (token) {
    app.addHook("onRequest", async (req, rep) => {
      const url = req.url.split("?")[0]!;
      if (!url.startsWith("/api/") || url === "/api/salud" || url === "/api/acceso") return;
      if (!igual(tokenDe(req))) return rep.code(401).send({ error: "acceso requerido" });
    });
  }
  app.post("/api/acceso", async (req, rep) => {
    if (!token) return { ok: true, protegido: false };
    const ip = req.ip, ahora = Date.now();
    const i = intentos.get(ip) ?? { n: 0, desde: ahora };
    if (ahora - i.desde > 60_000) { i.n = 0; i.desde = ahora; }
    if (++i.n > 10) { intentos.set(ip, i); return rep.code(429).send({ error: "demasiados intentos; espera un minuto" }); }
    intentos.set(ip, i);
    const t = String((req.body as { token?: unknown })?.token ?? "");
    if (!igual(t)) return rep.code(401).send({ error: "token incorrecto" });
    const seguro = req.protocol === "https" || req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
    rep.header("set-cookie", `valida_token=${encodeURIComponent(t)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${seguro}`);
    return { ok: true, protegido: true };
  });

  // ── Dominios y corridas ───────────────────────────────────────────────────
  const dominios = (): Dominio[] =>
    readdirSync(dirDominios)
      .filter((d) => !d.startsWith("_") && existsSync(join(dirDominios, d, "dominio.yaml")))
      .map((d) => cargarDominio(join(dirDominios, d)));
  const dominio = (id: string) => (/^[a-z0-9-]+$/.test(id) && existsSync(join(dirDominios, id, "dominio.yaml")) ? cargarDominio(join(dirDominios, id)) : null);

  const corridaIds = () => (existsSync(dirCorridas) ? readdirSync(dirCorridas).filter((d) => existsSync(join(dirCorridas, d, "corrida.json"))).sort().reverse() : []);
  const leerCorrida = (id: string) => {
    if (!corridaIds().includes(id)) return null;
    return JSON.parse(readFileSync(join(dirCorridas, id, "corrida.json"), "utf8"));
  };
  const guardarCorrida = (c: { id: string }) => writeFileSync(join(dirCorridas, c.id, "corrida.json"), JSON.stringify(c, null, 1));
  const leerRevisiones = (id: string) => {
    const ruta = join(dirCorridas, id, "revisiones.json");
    return existsSync(ruta) ? JSON.parse(readFileSync(ruta, "utf8")) : {};
  };

  /** Registro docId → archivo: marcos de dominio y documentos revisados en corridas. */
  const archivos = () => {
    const m = new Map<string, string>();
    for (const d of dominios()) if (d.marco.archivo && d.marco.sha256) m.set(docIdDe(d.marco.sha256)!, abs(d.marco.archivo));
    for (const id of corridaIds()) {
      const c = leerCorrida(id);
      if (c?.documento?.id && c.documento.archivo) m.set(c.documento.id, abs(c.documento.archivo));
    }
    return m;
  };
  const cacheDocs = new Map<string, Promise<DocumentoIngerido>>();
  const ingerido = (docId: string) => {
    const ruta = archivos().get(docId);
    if (!ruta) return null;
    if (!cacheDocs.has(docId)) cacheDocs.set(docId, ingerirPdf(readFileSync(ruta), ruta.split(/[\\/]/).pop()!));
    return cacheDocs.get(docId)!;
  };

  app.get("/api/salud", async () => ({ ok: true }));

  app.get("/api/config", async () => ({
    agentes: op.llamador
      ? { disponible: true, modelos: MODELOS }
      : { disponible: false, modelos: MODELOS, motivo: "Sin endpoint de modelo autorizado configurado (ANTHROPIC_API_KEY o equivalente). Los documentos de clientes solo se envían a un endpoint autorizado." },
    acceso: { protegido: !!token },
  }));

  app.get("/api/taxonomia", async () => TAXONOMIA);

  app.get("/api/dominios", async () =>
    dominios().map((x) => ({
      id: x.id, nombre: x.nombre, sector: x.sector, especialistas: x.especialistas.map((e) => ({ id: e.id, nombre: e.nombre })),
      escala: x.escala ? "cargada" : "pendiente", marco: { ...x.marco, docId: docIdDe(x.marco.sha256) },
      riesgos: x.riesgos, riesgosSector: x.riesgos_sector, cobertura: coberturaRiesgos(x.riesgos.map((r) => r.id)),
    })),
  );

  app.get("/api/corridas", async () =>
    corridaIds().map((id) => {
      const c = leerCorrida(id);
      return {
        id, fecha: c.fecha, dominio: c.dominio, documento: c.documento, conteo: c.conteo, estado: c.estado ?? "lista", recall: c.metricas?.recall ?? null, precision: c.metricas?.precision ?? null,
        demo: !!c.metricas || String(c.ejecutor ?? "").startsWith("Demostración"),
      };
    }),
  );

  app.get<{ Params: { id: string } }>("/api/corridas/:id", async (req, rep) => {
    const c = leerCorrida(req.params.id);
    if (!c) return rep.code(404).send({ error: "corrida no existe" });
    const d = cargarDominio(join(dirDominios, c.dominio));
    const requisitos = cargarRequisitos(d).requisitos;
    return { estado: "lista", ...c, requisitos, revisiones: leerRevisiones(req.params.id), marcoDocId: docIdDe(d.marco.sha256), especialistas: d.especialistas.map((e) => ({ id: e.id, nombre: e.nombre })) };
  });

  // Humano en el loop: aprobar o rechazar un hallazgo / veredicto. Se persiste con fecha.
  app.post<{ Params: { id: string } }>("/api/corridas/:id/revisiones", async (req, rep) => {
    if (!leerCorrida(req.params.id)) return rep.code(404).send({ error: "corrida no existe" });
    const r = Revision.safeParse(req.body);
    if (!r.success) return rep.code(400).send({ error: r.error.issues[0]?.message });
    const todas = leerRevisiones(req.params.id);
    todas[r.data.clave] = { estado: r.data.estado, nota: r.data.nota, fecha: new Date().toISOString() };
    writeFileSync(join(dirCorridas, req.params.id, "revisiones.json"), JSON.stringify(todas, null, 1));
    return todas[r.data.clave];
  });

  // ── Nuevo encargo: sube un PDF y crea una corrida pendiente ───────────────
  app.post<{ Querystring: { dominio?: string; nombre?: string } }>("/api/encargos", async (req, rep) => {
    const d = dominio(String(req.query.dominio ?? ""));
    if (!d) return rep.code(400).send({ error: "dominio no existe" });
    const bytes = req.body as Buffer;
    if (!Buffer.isBuffer(bytes) || bytes.subarray(0, 5).toString() !== "%PDF-") return rep.code(400).send({ error: "se espera un PDF" });
    const nombre = String(req.query.nombre ?? "documento.pdf").split(/[\\/]/).pop()!.slice(0, 120);
    let doc: DocumentoIngerido;
    try { doc = await ingerirPdf(new Uint8Array(bytes), nombre); }
    catch (e) { return rep.code(422).send({ error: e instanceof ErrorSinTexto ? e.message : `no se pudo leer el PDF: ${(e as Error).message}` }); }
    if (doc.paginasSinTexto.length === doc.paginas.length) return rep.code(422).send({ error: new ErrorSinTexto(nombre).message });
    const id = `${new Date().toISOString().slice(0, 10)}-${slug(nombre.replace(/\.pdf$/i, ""))}-${doc.sha256.slice(0, 6)}`;
    if (leerCorrida(id)) return rep.code(409).send({ error: "ese documento ya tiene un encargo hoy", id });
    const dir = join(dirCorridas, id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "documento.pdf"), bytes);
    const c = {
      id, fecha: new Date().toISOString(), ejecutor: "pendiente", dominio: d.id, estado: "pendiente",
      documento: { id: doc.id, archivo: join(dir, "documento.pdf"), nombre, sha256: doc.sha256, paginas: doc.paginas.length, paginasSinTexto: doc.paginasSinTexto },
      grupos: [], conteo: {}, metricas: null,
      consolidado: { veredictos: [], rechazados: [], faltantes: [], desconocidos: [], duplicados: [], citasFallidas: [], incoherencias: [] },
    };
    guardarCorrida(c);
    return rep.code(201).send({ id });
  });

  // ── Ejecutar agentes (en segundo plano; el progreso queda en corrida.json) ─
  const enCurso = new Set<string>();
  app.post<{ Params: { id: string } }>("/api/corridas/:id/ejecutar", async (req, rep) => {
    const c = leerCorrida(req.params.id);
    if (!c) return rep.code(404).send({ error: "corrida no existe" });
    if (!op.llamador) return rep.code(409).send({ error: "sin endpoint de modelo autorizado configurado" });
    if (enCurso.has(c.id)) return rep.code(409).send({ error: "ya se está ejecutando" });
    if (c.consolidado.veredictos.length) return rep.code(409).send({ error: "la corrida ya tiene veredictos" });
    const d = cargarDominio(join(dirDominios, c.dominio));
    const requisitos = cargarRequisitos(d).requisitos;
    const doc = await ingerido(c.documento.id)!;
    enCurso.add(c.id);
    c.estado = "ejecutando"; c.progreso = { hechas: 0, total: 1, fase: "iniciando" };
    guardarCorrida(c);
    void ejecutar({ dominio: d, requisitos, documento: doc, llamar: op.llamador, alProgreso: (p) => { c.progreso = p; guardarCorrida(c); } })
      .then((r) => {
        const conteo: Record<string, number> = {};
        for (const v of r.consolidado.veredictos) conteo[v.cumple] = (conteo[v.cumple] ?? 0) + 1;
        mkdirSync(join(dirCorridas, c.id, "agentes"), { recursive: true });
        writeFileSync(join(dirCorridas, c.id, "agentes", "llamadas.json"), JSON.stringify(r.llamadas, null, 1));
        writeFileSync(join(dirCorridas, c.id, "agentes", "salidas.json"), JSON.stringify({ salidas: r.salidas, incoherencias: r.incoherencias }, null, 1));
        Object.assign(c, { estado: "lista", ejecutor: `VALIDA · ${MODELOS.especialista} (especialistas) + ${MODELOS.coherencia} (coherencia)`, grupos: r.salidas.map((s) => s.grupo), conteo, consolidado: r.consolidado, progreso: undefined });
        guardarCorrida(c);
      })
      .catch((e) => { c.estado = "error"; c.error = String((e as Error).message).slice(0, 500); guardarCorrida(c); })
      .finally(() => enCurso.delete(c.id));
    return rep.code(202).send({ estado: "ejecutando" });
  });

  // ── Revisión en Claude Code (sin API): paquete → salidas → importación ──
  const sinVeredictos = (c: { consolidado: { veredictos: unknown[] } }) => c.consolidado.veredictos.length === 0;

  app.get<{ Params: { id: string } }>("/api/corridas/:id/paquete", async (req, rep) => {
    const c = leerCorrida(req.params.id);
    if (!c) return rep.code(404).send({ error: "corrida no existe" });
    if (!sinVeredictos(c)) return rep.code(409).send({ error: "la corrida ya tiene veredictos" });
    const d = cargarDominio(join(dirDominios, c.dominio));
    const doc = await ingerido(c.documento.id)!;
    const ruta = archivos().get(c.documento.id)!;
    const buf = zip(entradasPaquete({
      corridaId: c.id, dominio: d, requisitos: cargarRequisitos(d).requisitos,
      documento: { id: doc.id, nombre: c.documento.nombre ?? ruta.split(/[\\/]/).pop()!, sha256: c.documento.sha256, paginas: doc.paginas },
      pdf: readFileSync(ruta),
    }));
    return adjunto(rep, `paquete-${c.id}.zip`, "application/zip", buf);
  });

  /** Importa las salidas de una revisión hecha fuera (Claude Code): se validan, se verifican las citas por código y se consolida. */
  app.post<{ Params: { id: string } }>("/api/corridas/:id/importar", async (req, rep) => {
    const c = leerCorrida(req.params.id);
    if (!c) return rep.code(404).send({ error: "corrida no existe" });
    if (enCurso.has(c.id)) return rep.code(409).send({ error: "ya se está ejecutando" });
    if (!sinVeredictos(c)) return rep.code(409).send({ error: "la corrida ya tiene veredictos" });
    const b = Importacion.safeParse(req.body);
    if (!b.success) return rep.code(400).send({ error: b.error.issues[0]?.message });
    const grupoDe = (n: string) => n.replace(/^salida-/, "").replace(/\.json$/, "");
    const nombres = b.data.archivos.map((a) => a.nombre);
    if (new Set(nombres).size !== nombres.length) return rep.code(400).send({ error: "hay archivos repetidos" });
    const noArreglo = b.data.archivos.find((a) => !Array.isArray(a.contenido));
    if (noArreglo) return rep.code(400).send({ error: `${noArreglo.nombre} no es un arreglo JSON` });
    const coh = b.data.archivos.find((a) => grupoDe(a.nombre) === "coherencia");
    const salidas = b.data.archivos.filter((a) => a !== coh).map((a) => ({ grupo: grupoDe(a.nombre), items: a.contenido as unknown[] }));
    if (!salidas.length) return rep.code(400).send({ error: "falta al menos una salida de especialista (salida-<familia>.json)" });

    const d = cargarDominio(join(dirDominios, c.dominio));
    const requisitos = cargarRequisitos(d).requisitos;
    const doc = await ingerido(c.documento.id)!;
    const consolidado = consolidar(c.documento.id, doc.paginas, requisitos.map((r) => r.id), salidas, (coh?.contenido as unknown[]) ?? []);
    const resumen = {
      veredictos: consolidado.veredictos.length, faltantes: consolidado.faltantes, rechazados: consolidado.rechazados,
      desconocidos: consolidado.desconocidos, duplicados: consolidado.duplicados, citasFallidas: consolidado.citasFallidas.length,
      incoherencias: consolidado.incoherencias.length, coherencia: !!coh,
    };
    // Sin veredicto para todos los requisitos la matriz quedaría incompleta: se pide completar en vez de rellenar en silencio.
    if (consolidado.faltantes.length) return rep.code(422).send({ error: `faltan ${consolidado.faltantes.length} requisitos sin veredicto válido (p. ej. ${consolidado.faltantes.slice(0, 5).join(", ")})`, ...resumen });

    const conteo: Record<string, number> = {};
    for (const v of consolidado.veredictos) conteo[v.cumple] = (conteo[v.cumple] ?? 0) + 1;
    const dir = join(dirCorridas, c.id, "agentes");
    mkdirSync(dir, { recursive: true });
    for (const a of b.data.archivos) writeFileSync(join(dir, a.nombre), JSON.stringify(a.contenido, null, 1));
    writeFileSync(join(dir, "importacion.json"), JSON.stringify({ fecha: new Date().toISOString(), archivos: nombres, ...resumen }, null, 1));
    Object.assign(c, {
      estado: "lista", ejecutor: "Claude Code (revisión importada; citas verificadas por VALIDA)",
      grupos: salidas.map((s) => s.grupo), conteo, consolidado, progreso: undefined, error: undefined,
    });
    guardarCorrida(c);
    return { ...resumen, conteo };
  });

  // ── Seguimiento entre revisiones del mismo marco ─────────────────────────
  const lista = (c: { estado?: string; consolidado: { veredictos: unknown[] } }) => (c.estado ?? "lista") === "lista" && c.consolidado.veredictos.length > 0;
  /**
   * Revisiones con las que se puede comparar: otras corridas listas del mismo dominio, la más reciente primero.
   * Por defecto se usa la más reciente anterior a la actual. Si ninguna es anterior, no se compara sola:
   * comparar contra una posterior va al revés y hay que pedirlo con ?contra=.
   */
  const seguimientoDe = (id: string, contra?: string): { status: number; error?: string; candidatas?: { id: string; fecha: string; documento: unknown; anterior: boolean }[]; seguimiento?: Seguimiento | null } => {
    const actual = leerCorrida(id);
    if (!actual) return { status: 404, error: "corrida no existe" };
    if (!lista(actual)) return { status: 409, error: "la corrida aún no tiene veredictos" };
    const candidatas = corridaIds().filter((x) => x !== id).map(leerCorrida)
      .filter((c) => c && c.dominio === actual.dominio && lista(c))
      .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
      .map((c) => ({ id: c.id as string, fecha: c.fecha as string, documento: c.documento, anterior: String(c.fecha) < String(actual.fecha) }));
    const elegida = contra ? candidatas.find((c) => c.id === contra) : candidatas.find((c) => c.anterior);
    if (contra && !elegida) return { status: 400, error: "esa revisión no existe o no es del mismo marco" };
    if (!elegida) return { status: 200, candidatas, seguimiento: null };
    const requisitos = cargarRequisitos(cargarDominio(join(dirDominios, actual.dominio))).requisitos.map((r) => r.id);
    return { status: 200, candidatas, seguimiento: compararCorridas({ ...leerCorrida(elegida.id), revisiones: leerRevisiones(elegida.id) }, actual, requisitos) };
  };

  app.get<{ Params: { id: string }; Querystring: { contra?: string } }>("/api/corridas/:id/seguimiento", async (req, rep) => {
    const r = seguimientoDe(req.params.id, req.query.contra || undefined);
    if (r.error) return rep.code(r.status).send({ error: r.error });
    return { candidatas: r.candidatas, seguimiento: r.seguimiento };
  });

  // ── Mapa de la norma: veredictos por sección del marco ───────────────────
  app.get<{ Params: { id: string } }>("/api/corridas/:id/mapa", async (req, rep) => {
    const c = leerCorrida(req.params.id);
    if (!c) return rep.code(404).send({ error: "corrida no existe" });
    const a = cargarRequisitos(cargarDominio(join(dirDominios, c.dominio)));
    return mapaNorma(a.cobertura, a.requisitos, c.consolidado.veredictos);
  });

  // ── Exportes (fase 7) ─────────────────────────────────────────────────────
  const contexto = (id: string): ContextoX | null => {
    const c = leerCorrida(id);
    if (!c) return null;
    const d = cargarDominio(join(dirDominios, c.dominio));
    const a = cargarRequisitos(d);
    return {
      corrida: c, requisitos: a.requisitos, cobertura: a.cobertura, revisiones: leerRevisiones(id),
      dominio: { id: d.id, nombre: d.nombre, emisor: d.marco.emisor, referencia: d.marco.referencia, version: d.marco.version, sha256: d.marco.sha256, escala: d.escala },
    };
  };
  const adjunto = (rep: FastifyReply, nombre: string, tipo: string, buf: Buffer) =>
    rep.type(tipo).header("content-disposition", `attachment; filename="${nombre}"`).send(buf);

  app.get<{ Params: { id: string }; Querystring: { contra?: string } }>("/api/corridas/:id/exportar/matriz.xlsx", async (req, rep) => {
    const x = contexto(req.params.id);
    if (!x) return rep.code(404).send({ error: "corrida no existe" });
    // Con ?contra=<id>, el Excel suma las hojas de seguimiento contra esa revisión anterior.
    if (req.query.contra) {
      const r = seguimientoDe(req.params.id, req.query.contra);
      if (r.error) return rep.code(r.status).send({ error: r.error });
      x.seguimiento = r.seguimiento ?? undefined;
    }
    return adjunto(rep, `matriz-${x.corrida.id}${x.seguimiento ? `-vs-${x.seguimiento.anterior.id}` : ""}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", await excelMatriz(x));
  });
  app.get<{ Params: { id: string } }>("/api/corridas/:id/exportar/informe.docx", async (req, rep) => {
    const x = contexto(req.params.id);
    if (!x) return rep.code(404).send({ error: "corrida no existe" });
    try { return adjunto(rep, `informe-${x.corrida.id}.docx`, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", await wordInforme(x)); }
    catch (e) { if (e instanceof SinAprobados) return rep.code(409).send({ error: e.message }); throw e; }
  });

  // ── Documentos ────────────────────────────────────────────────────────────
  app.get<{ Params: { docId: string } }>("/api/documentos/:docId/pdf", async (req, rep) => {
    const ruta = archivos().get(req.params.docId);
    if (!ruta) return rep.code(404).send({ error: "documento no registrado" });
    return rep.type("application/pdf").send(readFileSync(ruta));
  });

  /** Cajas (en puntos PDF, origen abajo-izquierda) de una cita verificada en su página. */
  app.get<{ Params: { docId: string }; Querystring: { pagina: string; cita: string } }>("/api/documentos/:docId/resaltado", async (req, rep) => {
    const p = ingerido(req.params.docId);
    if (!p) return rep.code(404).send({ error: "documento no registrado" });
    const doc = await p;
    const n = Number(req.query.pagina);
    const v = verificarCita(doc.paginas, { pagina: n, cita: String(req.query.cita ?? "") });
    const pag = doc.paginas.find((x) => x.n === n);
    if (!pag) return rep.code(404).send({ error: "página no existe" });
    return { verificada: v.verificada, estado: v.estado, motivo: v.motivo ?? null, ancho: pag.ancho, alto: pag.alto, cajas: v.rango ? cajasDeRango(pag, v.rango.inicio, v.rango.fin) : [] };
  });

  // Frontend compilado (apps/web/dist), si existe.
  const dirWeb = op.dirWeb === undefined ? abs("apps/web/dist") : op.dirWeb && abs(op.dirWeb);
  if (dirWeb && existsSync(dirWeb)) {
    const rw = resolve(dirWeb);
    const tipos: Record<string, string> = { js: "text/javascript", css: "text/css", html: "text/html", woff2: "font/woff2", woff: "font/woff", svg: "image/svg+xml", mjs: "text/javascript", map: "application/json", webmanifest: "application/manifest+json", png: "image/png" };
    app.get("/*", async (req, rep) => {
      const url = decodeURIComponent((req.url.split("?")[0] ?? "/"));
      const ruta = resolve(rw, "." + url);
      const archivo = ruta.startsWith(rw) && existsSync(ruta) && !url.endsWith("/") ? ruta : join(rw, "index.html");
      return rep.type(tipos[archivo.split(".").pop() ?? ""] ?? "application/octet-stream").send(readFileSync(archivo));
    });
  }
  return app;
}
