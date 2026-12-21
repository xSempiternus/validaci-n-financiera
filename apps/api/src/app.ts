import Fastify from "fastify";
import { cargarDominio, coberturaRiesgos, TAXONOMIA, type Dominio } from "@vf/core";
import { cargarRequisitos } from "@vf/marco";
import { ingerirPdf, cajasDeRango, type DocumentoIngerido } from "@vf/ingesta";
import { verificarCita } from "@vf/verificador";
import { readdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";

export interface OpcionesApp { dirDominios?: string; dirCorridas?: string; dirWeb?: string | null }

const Revision = z.object({
  clave: z.string().min(1).max(80),
  estado: z.enum(["aprobado", "rechazado", "pendiente"]),
  nota: z.string().max(2000).default(""),
});

/**
 * API de la plataforma. Solo sirve archivos registrados (marcos de dominio y documentos de corridas):
 * nunca rutas arbitrarias.
 */
export function crearApp(op: OpcionesApp = {}) {
  const dirDominios = op.dirDominios ?? "dominios";
  const dirCorridas = op.dirCorridas ?? "data/corridas";
  const app = Fastify({ logger: false });

  const dominios = (): Dominio[] =>
    readdirSync(dirDominios)
      .filter((d) => !d.startsWith("_") && existsSync(join(dirDominios, d, "dominio.yaml")))
      .map((d) => cargarDominio(join(dirDominios, d)));

  const corridaIds = () => (existsSync(dirCorridas) ? readdirSync(dirCorridas).filter((d) => existsSync(join(dirCorridas, d, "corrida.json"))).sort().reverse() : []);
  const leerCorrida = (id: string) => {
    if (!corridaIds().includes(id)) return null;
    return JSON.parse(readFileSync(join(dirCorridas, id, "corrida.json"), "utf8"));
  };

  /** Registro docId → archivo: marcos de dominio y documentos revisados en corridas. */
  const archivos = () => {
    const m = new Map<string, string>();
    for (const d of dominios()) if (d.marco.archivo && d.marco.sha256) m.set(`doc-${d.marco.sha256.slice(0, 12)}`, d.marco.archivo);
    for (const id of corridaIds()) {
      const c = leerCorrida(id);
      if (c?.documento?.id && c.documento.archivo) m.set(c.documento.id, c.documento.archivo);
    }
    return m;
  };
  const cacheDocs = new Map<string, Promise<DocumentoIngerido>>();
  const ingerido = (docId: string) => {
    const ruta = archivos().get(docId);
    if (!ruta) return null;
    if (!cacheDocs.has(docId)) cacheDocs.set(docId, ingerirPdf(readFileSync(ruta), ruta.split("/").pop()!));
    return cacheDocs.get(docId)!;
  };

  app.get("/api/salud", async () => ({ ok: true }));

  app.get("/api/taxonomia", async () => TAXONOMIA);

  app.get("/api/dominios", async () =>
    dominios().map((x) => ({
      id: x.id, nombre: x.nombre, sector: x.sector, especialistas: x.especialistas.map((e) => ({ id: e.id, nombre: e.nombre })),
      escala: x.escala ? "cargada" : "pendiente", marco: { ...x.marco, docId: x.marco.sha256 ? `doc-${x.marco.sha256.slice(0, 12)}` : null },
      riesgos: x.riesgos, riesgosSector: x.riesgos_sector, cobertura: coberturaRiesgos(x.riesgos.map((r) => r.id)),
    })),
  );

  app.get("/api/corridas", async () =>
    corridaIds().map((id) => {
      const c = leerCorrida(id);
      return { id, fecha: c.fecha, dominio: c.dominio, documento: c.documento, conteo: c.conteo, recall: c.metricas?.recall ?? null, precision: c.metricas?.precision ?? null };
    }),
  );

  app.get<{ Params: { id: string } }>("/api/corridas/:id", async (req, rep) => {
    const c = leerCorrida(req.params.id);
    if (!c) return rep.code(404).send({ error: "corrida no existe" });
    const d = cargarDominio(join(dirDominios, c.dominio));
    const requisitos = cargarRequisitos(d).requisitos;
    const rutaRev = join(dirCorridas, req.params.id, "revisiones.json");
    const revisiones = existsSync(rutaRev) ? JSON.parse(readFileSync(rutaRev, "utf8")) : {};
    return { ...c, requisitos, revisiones, marcoDocId: d.marco.sha256 ? `doc-${d.marco.sha256.slice(0, 12)}` : null, especialistas: d.especialistas.map((e) => ({ id: e.id, nombre: e.nombre })) };
  });

  // Humano en el loop: aprobar o rechazar un hallazgo / veredicto. Se persiste con fecha.
  app.post<{ Params: { id: string } }>("/api/corridas/:id/revisiones", async (req, rep) => {
    if (!leerCorrida(req.params.id)) return rep.code(404).send({ error: "corrida no existe" });
    const r = Revision.safeParse(req.body);
    if (!r.success) return rep.code(400).send({ error: r.error.issues[0]?.message });
    const ruta = join(dirCorridas, req.params.id, "revisiones.json");
    const todas = existsSync(ruta) ? JSON.parse(readFileSync(ruta, "utf8")) : {};
    todas[r.data.clave] = { estado: r.data.estado, nota: r.data.nota, fecha: new Date().toISOString() };
    writeFileSync(ruta, JSON.stringify(todas, null, 1));
    return todas[r.data.clave];
  });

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
  const dirWeb = op.dirWeb === undefined ? "apps/web/dist" : op.dirWeb;
  if (dirWeb && existsSync(dirWeb)) {
    const raiz = resolve(dirWeb);
    const tipos: Record<string, string> = { js: "text/javascript", css: "text/css", html: "text/html", woff2: "font/woff2", woff: "font/woff", svg: "image/svg+xml", mjs: "text/javascript", map: "application/json", webmanifest: "application/manifest+json" };
    app.get("/*", async (req, rep) => {
      const url = decodeURIComponent((req.url.split("?")[0] ?? "/"));
      const ruta = resolve(raiz, "." + url);
      const archivo = ruta.startsWith(raiz) && existsSync(ruta) && !url.endsWith("/") ? ruta : join(raiz, "index.html");
      return rep.type(tipos[archivo.split(".").pop() ?? ""] ?? "application/octet-stream").send(readFileSync(archivo));
    });
  }
  return app;
}
