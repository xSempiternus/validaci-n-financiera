import { describe, it, expect } from "vitest";
import { mkdtempSync, cpSync, existsSync, readFileSync } from "node:fs";
import type { Llamador } from "@vf/agentes";
import { borradoresHallazgos } from "@vf/core";
import { tmpdir } from "node:os";
import { inflateRawSync } from "node:zlib";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { crearApp } from "../src/app.js";

const CORRIDA = "2026-12-21-iape-austral";
const app = () => crearApp({ dirWeb: null });

describe("API", () => {
  it("/api/salud", async () => {
    expect((await app().inject({ method: "GET", url: "/api/salud" })).json()).toEqual({ ok: true });
  });

  it("/api/dominios: paquete CMF con sector, escala pendiente y cobertura de riesgos", async () => {
    const d = (await app().inject({ method: "GET", url: "/api/dominios" })).json().find((x: { id: string }) => x.id === "cmf-ran-21-13");
    expect(d).toMatchObject({ sector: "banca", escala: "pendiente" });
    expect(d.especialistas).toHaveLength(6);
    expect(d.marco.sha256).toBe("bfaf6fc61b25ba80b77abf9c258d15bc1650489f195d67d8bb2d5d1361e5c121");
    expect(d.cobertura.sinMarco).toContain("liquidez");
  });

  it("/api/corridas y detalle con requisitos", async () => {
    const lista = (await app().inject({ method: "GET", url: "/api/corridas" })).json();
    expect(lista.map((c: { id: string }) => c.id)).toContain(CORRIDA);
    const c = (await app().inject({ method: "GET", url: `/api/corridas/${CORRIDA}` })).json();
    expect(c.consolidado.veredictos).toHaveLength(168);
    expect(c.requisitos).toHaveLength(168);
    expect((await app().inject({ method: "GET", url: "/api/corridas/..%2F..%2Fetc" })).statusCode).toBe(404);
  });

  it("resaltado: cita verificada devuelve cajas; cita alterada no", async () => {
    const ok = (await app().inject({ method: "GET", url: `/api/documentos/doc-4fc2789b29dc/resaltado?pagina=5&cita=${encodeURIComponent("La PD estresada se calcula con un factor de 1,35")}` })).json();
    expect(ok.verificada).toBe(true);
    expect(ok.cajas.length).toBeGreaterThan(0);
    const mal = (await app().inject({ method: "GET", url: `/api/documentos/doc-4fc2789b29dc/resaltado?pagina=5&cita=${encodeURIComponent("La PD estresada se calcula con un factor de 1,53")}` })).json();
    expect(mal.verificada).toBe(false);
    expect(mal.cajas).toEqual([]);
  });

  it("solo sirve PDFs registrados", async () => {
    expect((await app().inject({ method: "GET", url: "/api/documentos/doc-4fc2789b29dc/pdf" })).headers["content-type"]).toBe("application/pdf");
    expect((await app().inject({ method: "GET", url: "/api/documentos/..%2Fpackage.json/pdf" })).statusCode).toBe(404);
  });

  it("revisiones: aprobar persiste; estado inválido se rechaza", async () => {
    const dir = mkdtempSync(join(tmpdir(), "vf-"));
    cpSync(`data/corridas/${CORRIDA}`, join(dir, CORRIDA), { recursive: true });
    const a = crearApp({ dirCorridas: dir, dirWeb: null });
    const r = await a.inject({ method: "POST", url: `/api/corridas/${CORRIDA}/revisiones`, payload: { clave: "II.3-02", estado: "aprobado", nota: "ok" } });
    expect(r.json().estado).toBe("aprobado");
    expect(existsSync(join(dir, CORRIDA, "revisiones.json"))).toBe(true);
    const c = (await a.inject({ method: "GET", url: `/api/corridas/${CORRIDA}` })).json();
    expect(c.revisiones["II.3-02"].estado).toBe("aprobado");
    expect((await a.inject({ method: "POST", url: `/api/corridas/${CORRIDA}/revisiones`, payload: { clave: "x", estado: "quizas" } })).statusCode).toBe(400);
  });
});

describe("visor: toda evidencia de la corrida se puede resaltar", () => {
  it("cada cita verificada devuelve ≥1 caja en su página", async () => {
    const a = app();
    const c = (await a.inject({ method: "GET", url: `/api/corridas/${CORRIDA}` })).json();
    const ev = c.consolidado.veredictos.flatMap((v: { evidencias: { pagina: number; cita: string }[] }) => v.evidencias);
    expect(ev.length).toBeGreaterThanOrEqual(30);
    let sinCaja = 0;
    for (const e of ev) {
      const r = (await a.inject({ method: "GET", url: `/api/documentos/${c.documento.id}/resaltado?pagina=${e.pagina}&cita=${encodeURIComponent(e.cita)}` })).json();
      if (!r.verificada || r.cajas.length === 0) sinCaja++;
    }
    expect(sinCaja).toBe(0);
  });
});

describe("encargo nuevo → agentes → revisión → exportes", () => {
  const DIR = "data/corridas/2026-12-21-iape-austral/agentes";
  const grabadas = new Map<string, unknown>();
  for (const f of ["A", "B", "C", "D"]) for (const v of JSON.parse(readFileSync(`${DIR}/salida-${f}.json`, "utf8"))) grabadas.set(v.requisitoId, { busquedaAusencia: null, supuestos: [], ...v });
  const coh = JSON.parse(readFileSync(`${DIR}/salida-coherencia.json`, "utf8"));
  const replica: Llamador = async (p) => (p.rol === "coherencia" ? { incoherencias: coh } : { veredictos: p.etiqueta.requisitos!.map((id) => grabadas.get(id)) });

  it("flujo completo con llamador de réplica", async () => {
    const dir = mkdtempSync(join(tmpdir(), "vf-enc-"));
    const a = crearApp({ dirCorridas: dir, dirWeb: null, llamador: replica });
    const pdf = readFileSync("data/fixtures/iape-austral/iape-banco-austral-demo.pdf");
    expect((await a.inject({ method: "POST", url: "/api/encargos?dominio=no-existe", headers: { "content-type": "application/pdf" }, payload: pdf })).statusCode).toBe(400);
    expect((await a.inject({ method: "POST", url: "/api/encargos?dominio=cmf-ran-21-13", headers: { "content-type": "application/pdf" }, payload: Buffer.from("hola") })).statusCode).toBe(400);
    const r = await a.inject({ method: "POST", url: "/api/encargos?dominio=cmf-ran-21-13&nombre=IAPE%20Austral.pdf", headers: { "content-type": "application/pdf" }, payload: pdf });
    expect(r.statusCode).toBe(201);
    const id = r.json().id as string;
    expect(id).toMatch(/-iape-austral-4fc278$/);
    let c = (await a.inject({ method: "GET", url: `/api/corridas/${id}` })).json();
    expect(c.estado).toBe("pendiente");
    expect((await a.inject({ method: "GET", url: `/api/corridas/${id}/exportar/informe.docx` })).statusCode).toBe(409);

    expect((await a.inject({ method: "POST", url: `/api/corridas/${id}/ejecutar` })).statusCode).toBe(202);
    for (let i = 0; i < 100 && c.estado !== "lista"; i++) { await new Promise((s) => setTimeout(s, 50)); c = (await a.inject({ method: "GET", url: `/api/corridas/${id}` })).json(); }
    expect(c.estado).toBe("lista");
    expect(c.consolidado.veredictos).toHaveLength(168);
    expect(c.conteo).toEqual({ No: 134, "Sí, con observaciones": 20, Sí: 7, "No aplica": 7 });
    expect((await a.inject({ method: "POST", url: `/api/corridas/${id}/ejecutar` })).statusCode).toBe(409);
    // la evidencia del encargo nuevo resalta en su PDF
    const ev = c.consolidado.veredictos.find((v: { requisitoId: string }) => v.requisitoId === "II.3-02").evidencias[0];
    expect((await a.inject({ method: "GET", url: `/api/documentos/${ev.documentoId}/resaltado?pagina=${ev.pagina}&cita=${encodeURIComponent(ev.cita)}` })).json().cajas.length).toBeGreaterThan(0);

    const x = await a.inject({ method: "GET", url: `/api/corridas/${id}/exportar/matriz.xlsx` });
    expect(x.statusCode).toBe(200);
    expect(x.headers["content-disposition"]).toContain("matriz-");
    const xl = new ExcelJS.Workbook();
    await xl.xlsx.load(x.rawPayload as never);
    expect(xl.getWorksheet("Mapa de la norma")!.getRow(xl.getWorksheet("Mapa de la norma")!.rowCount).getCell(3).value).toBe(168);
    expect((await a.inject({ method: "GET", url: `/api/corridas/${id}/exportar/informe.docx` })).json().error).toMatch(/Quedan 77/);
    for (const h of borradoresHallazgos(c)) await a.inject({ method: "POST", url: `/api/corridas/${id}/revisiones`, payload: { clave: h.clave, estado: h.clave === "II.3-02" ? "aprobado" : "rechazado" } });
    const w = await a.inject({ method: "GET", url: `/api/corridas/${id}/exportar/informe.docx` });
    expect(w.statusCode).toBe(200);
    expect(w.rawPayload.subarray(0, 2).toString()).toBe("PK");
  });

  it("/api/corridas/:id/mapa: veredictos de la demo por sección del RAN 21-13", async () => {
    const r = await app().inject({ method: "GET", url: `/api/corridas/${CORRIDA}/mapa` });
    expect(r.statusCode).toBe(200);
    const m = r.json();
    expect(m.partes.map((p: { parte: string }) => p.parte)).toEqual(["I", "II", "III", "IV", "V", "Anexo 1", "Anexo 2", "Anexo 3"]);
    expect(m.total).toBe(168);
    expect(m.conteo).toEqual({ No: 134, "Sí, con observaciones": 20, Sí: 7, "No aplica": 7, "Sin veredicto": 0 });
    expect((await app().inject({ method: "GET", url: "/api/corridas/no-existe/mapa" })).statusCode).toBe(404);
  });

  it("sin llamador no ejecuta (no hay endpoint autorizado)", async () => {
    const a = crearApp({ dirWeb: null });
    expect((await a.inject({ method: "GET", url: "/api/config" })).json().agentes.disponible).toBe(false);
    expect((await a.inject({ method: "POST", url: `/api/corridas/${CORRIDA}/ejecutar` })).statusCode).toBe(409);
  });
});

/** Lector mínimo de ZIP (directorio central) para revisar el paquete. */
function leerZip(buf: Buffer): Map<string, Buffer> {
  const fin = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const n = buf.readUInt16LE(fin + 10);
  let p = buf.readUInt32LE(fin + 16);
  const m = new Map<string, Buffer>();
  for (let i = 0; i < n; i++) {
    expect(buf.readUInt32LE(p)).toBe(0x02014b50);
    const metodo = buf.readUInt16LE(p + 10), tam = buf.readUInt32LE(p + 20), ln = buf.readUInt16LE(p + 28), lx = buf.readUInt16LE(p + 30), lc = buf.readUInt16LE(p + 32);
    const nombre = buf.subarray(p + 46, p + 46 + ln).toString("utf8");
    const loc = buf.readUInt32LE(p + 42);
    const ini = loc + 30 + buf.readUInt16LE(loc + 26) + buf.readUInt16LE(loc + 28);
    const datos = buf.subarray(ini, ini + tam);
    m.set(nombre, metodo === 8 ? inflateRawSync(datos) : datos);
    p += 46 + ln + lx + lc;
  }
  return m;
}

describe("revisión en Claude Code: paquete → importar", () => {
  const DIR = "data/corridas/2026-12-21-iape-austral/agentes";
  const archivo = (f: string) => ({ nombre: f, contenido: JSON.parse(readFileSync(`${DIR}/${f}`, "utf8")) });
  const SALIDAS = ["salida-A.json", "salida-B.json", "salida-C.json", "salida-D.json", "salida-coherencia.json"];
  const pdf = readFileSync("data/fixtures/iape-austral/iape-banco-austral-demo.pdf");
  const nuevo = async () => {
    const a = crearApp({ dirCorridas: mkdtempSync(join(tmpdir(), "vf-imp-")), dirWeb: null });
    const id = (await a.inject({ method: "POST", url: "/api/encargos?dominio=cmf-ran-21-13&nombre=IAPE%20Austral.pdf", headers: { "content-type": "application/pdf" }, payload: pdf })).json().id as string;
    return { a, id };
  };

  it("el paquete trae documento, requisitos por familia, guías e instrucciones", async () => {
    const { a, id } = await nuevo();
    const r = await a.inject({ method: "GET", url: `/api/corridas/${id}/paquete` });
    expect(r.statusCode).toBe(200);
    expect(r.headers["content-type"]).toBe("application/zip");
    expect(r.headers["content-disposition"]).toContain(`paquete-${id}.zip`);
    const z = leerZip(r.rawPayload);
    expect(z.get("documento.pdf")!.equals(pdf)).toBe(true);
    expect(z.get("documento.txt")!.toString()).toContain("La PD estresada se calcula con un factor de 1,35");
    const familias = [...z.keys()].filter((k) => k.startsWith("requisitos/"));
    const reqs = familias.flatMap((k) => JSON.parse(z.get(k)!.toString()) as { id: string; exigencia: string }[]);
    expect(reqs).toHaveLength(168);
    expect(new Set(reqs.map((x) => x.id)).size).toBe(168);
    for (const k of familias) expect(z.has(k.replace(/^requisitos\/requisitos-(.+)\.json$/, "especialistas/$1.md"))).toBe(true);
    expect(z.get("INSTRUCCIONES.md")!.toString()).toMatch(/salida-coherencia\.json/);
    expect(JSON.parse(z.get("manifiesto.json")!.toString())).toMatchObject({ corridaId: id, documentoId: "doc-4fc2789b29dc" });
    expect((await a.inject({ method: "GET", url: "/api/corridas/no-existe/paquete" })).statusCode).toBe(404);
  });

  it("importar las salidas de la corrida de ejemplo deja la corrida lista con matriz y hallazgos", async () => {
    const { a, id } = await nuevo();
    const r = await a.inject({ method: "POST", url: `/api/corridas/${id}/importar`, payload: { archivos: SALIDAS.map(archivo) } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ veredictos: 168, citasFallidas: 0, coherencia: true, conteo: { No: 134, "Sí, con observaciones": 20, Sí: 7, "No aplica": 7 } });
    const c = (await a.inject({ method: "GET", url: `/api/corridas/${id}` })).json();
    expect(c.estado).toBe("lista");
    expect(c.ejecutor).toMatch(/Claude Code/);
    expect(c.grupos).toEqual(["A", "B", "C", "D"]);
    expect(c.consolidado.incoherencias.every((i: { citasVerificadas: boolean }) => i.citasVerificadas)).toBe(true);
    expect(borradoresHallazgos(c).length).toBe(77);
    // la evidencia importada resalta en el PDF del encargo
    const ev = c.consolidado.veredictos.find((v: { requisitoId: string }) => v.requisitoId === "II.3-02").evidencias[0];
    expect((await a.inject({ method: "GET", url: `/api/documentos/${ev.documentoId}/resaltado?pagina=${ev.pagina}&cita=${encodeURIComponent(ev.cita)}` })).json().cajas.length).toBeGreaterThan(0);
    expect((await a.inject({ method: "GET", url: `/api/corridas/${id}/exportar/matriz.xlsx` })).statusCode).toBe(200);
    // no se reimporta ni se descarga el paquete de una corrida lista
    expect((await a.inject({ method: "POST", url: `/api/corridas/${id}/importar`, payload: { archivos: SALIDAS.map(archivo) } })).statusCode).toBe(409);
    expect((await a.inject({ method: "GET", url: `/api/corridas/${id}/paquete` })).statusCode).toBe(409);
  });

  it("cita alterada: se importa pero queda marcada como fallida y no genera hallazgo", async () => {
    const { a, id } = await nuevo();
    const arch = SALIDAS.map(archivo);
    const v = (arch[0]!.contenido as { requisitoId: string; evidencias: { cita: string }[] }[]).find((x) => x.evidencias.length)!;
    v.evidencias[0]!.cita = v.evidencias[0]!.cita.replace(/\d/, (d) => String((Number(d) + 1) % 10)) + " inventado";
    const r = (await a.inject({ method: "POST", url: `/api/corridas/${id}/importar`, payload: { archivos: arch } })).json();
    expect(r.citasFallidas).toBe(1);
    const c = (await a.inject({ method: "GET", url: `/api/corridas/${id}` })).json();
    expect(c.consolidado.citasFallidas[0].requisitoId).toBe(v.requisitoId);
  });

  it("rechaza importaciones incompletas o mal formadas sin tocar la corrida", async () => {
    const { a, id } = await nuevo();
    const post = (archivos: unknown) => a.inject({ method: "POST", url: `/api/corridas/${id}/importar`, payload: { archivos } });
    const incompleta = await post([archivo("salida-A.json"), archivo("salida-coherencia.json")]);
    expect(incompleta.statusCode).toBe(422);
    expect(incompleta.json().error).toMatch(/faltan \d+ requisitos/);
    expect((await post([{ nombre: "../x.json", contenido: [] }])).statusCode).toBe(400);
    expect((await post([{ nombre: "salida-A.json", contenido: { no: "arreglo" } }])).statusCode).toBe(400);
    expect((await post([archivo("salida-coherencia.json")])).statusCode).toBe(400);
    expect((await post([archivo("salida-A.json"), archivo("salida-A.json")])).statusCode).toBe(400);
    expect((await a.inject({ method: "GET", url: `/api/corridas/${id}` })).json().estado).toBe("pendiente");
  });
});

describe("acceso con token (modo servidor)", () => {
  const T = "x".repeat(32);
  it("sin token 401; con token o cookie 200; salud abierta", async () => {
    const a = crearApp({ dirWeb: null, token: T });
    expect((await a.inject({ method: "GET", url: "/api/salud" })).statusCode).toBe(200);
    expect((await a.inject({ method: "GET", url: "/api/corridas" })).statusCode).toBe(401);
    expect((await a.inject({ method: "GET", url: "/api/corridas", headers: { authorization: `Bearer ${T}` } })).statusCode).toBe(200);
    expect((await a.inject({ method: "POST", url: "/api/acceso", payload: { token: "malo" } })).statusCode).toBe(401);
    const ok = await a.inject({ method: "POST", url: "/api/acceso", payload: { token: T } });
    const cookie = String(ok.headers["set-cookie"]);
    expect(cookie).toContain("HttpOnly");
    expect((await a.inject({ method: "GET", url: "/api/corridas", headers: { cookie: cookie.split(";")[0]! } })).statusCode).toBe(200);
  });
  it("limita intentos de acceso", async () => {
    const a = crearApp({ dirWeb: null, token: T });
    let ultimo = 0;
    for (let i = 0; i < 11; i++) ultimo = (await a.inject({ method: "POST", url: "/api/acceso", payload: { token: "malo" } })).statusCode;
    expect(ultimo).toBe(429);
  });
});

describe("seguimiento entre revisiones", () => {
  const V2 = "2026-12-29-iape-austral-v2";
  it("elige sola la revisión anterior del mismo marco y compara", async () => {
    const r = (await app().inject({ method: "GET", url: `/api/corridas/${V2}/seguimiento` })).json();
    expect(r.candidatas.map((c: { id: string }) => c.id)).toEqual([CORRIDA]);
    expect(r.seguimiento.anterior.id).toBe(CORRIDA);
    expect(r.seguimiento.actual.id).toBe(V2);
    expect(r.seguimiento.filas).toHaveLength(168);
    expect(r.seguimiento.conteo).toMatchObject({ resuelta: 4, mejoro: 2, empeoro: 1, nueva: 1, "sin-comparacion": 0 });
  });

  it("los hallazgos aprobados de la revisión anterior se siguen; contra inválido o corrida inexistente, error", async () => {
    const dir = mkdtempSync(join(tmpdir(), "vf-"));
    for (const id of [CORRIDA, V2]) cpSync(`data/corridas/${id}`, join(dir, id), { recursive: true });
    const a = crearApp({ dirCorridas: dir, dirWeb: null });
    await a.inject({ method: "POST", url: `/api/corridas/${CORRIDA}/revisiones`, payload: { clave: "A1-15", estado: "aprobado", nota: "" } });
    await a.inject({ method: "POST", url: `/api/corridas/${CORRIDA}/revisiones`, payload: { clave: "A1-17", estado: "aprobado", nota: "" } });
    const r = (await a.inject({ method: "GET", url: `/api/corridas/${V2}/seguimiento?contra=${CORRIDA}` })).json();
    expect(Object.fromEntries(r.seguimiento.hallazgos.map((h: { clave: string; estado: string }) => [h.clave, h.estado]))).toEqual({ "A1-15": "cerrado", "A1-17": "pendiente" });
    expect((await a.inject({ method: "GET", url: `/api/corridas/${V2}/seguimiento?contra=..%2F..` })).statusCode).toBe(400);
    expect((await a.inject({ method: "GET", url: `/api/corridas/${V2}/seguimiento?contra=${V2}` })).statusCode).toBe(400);
    expect((await a.inject({ method: "GET", url: `/api/corridas/no-existe/seguimiento` })).statusCode).toBe(404);
    // La revisión más antigua no tiene una anterior: no compara sola (sería al revés), pero ofrece la posterior.
    const inv = (await a.inject({ method: "GET", url: `/api/corridas/${CORRIDA}/seguimiento` })).json();
    expect(inv.candidatas.map((c: { id: string; anterior: boolean }) => [c.id, c.anterior])).toEqual([[V2, false]]);
    expect(inv.seguimiento).toBeNull();
    const lista = (await a.inject({ method: "GET", url: "/api/corridas" })).json();
    expect(lista.every((c: { demo: boolean }) => c.demo)).toBe(true);
  });

  it("Excel con ?contra suma la hoja de seguimiento; sin contra, no", async () => {
    const a = app();
    const con = await a.inject({ method: "GET", url: `/api/corridas/${V2}/exportar/matriz.xlsx?contra=${CORRIDA}` });
    expect(con.statusCode).toBe(200);
    expect(con.headers["content-disposition"]).toContain(`matriz-${V2}-vs-${CORRIDA}.xlsx`);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(con.rawPayload as never);
    expect(wb.getWorksheet("Seguimiento")!.rowCount).toBe(169);
    const sin = await a.inject({ method: "GET", url: `/api/corridas/${V2}/exportar/matriz.xlsx` });
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.load(sin.rawPayload as never);
    expect(wb2.getWorksheet("Seguimiento")).toBeUndefined();
    expect((await a.inject({ method: "GET", url: `/api/corridas/${V2}/exportar/matriz.xlsx?contra=otra` })).statusCode).toBe(400);
  });

  it("toda cita de la corrida v2 se resalta en el PDF v2", async () => {
    const a = app();
    const c = (await a.inject({ method: "GET", url: `/api/corridas/${V2}` })).json();
    const ev = c.consolidado.veredictos.flatMap((v: { evidencias: { pagina: number; cita: string }[] }) => v.evidencias);
    let sinCaja = 0;
    for (const e of ev) {
      const r = (await a.inject({ method: "GET", url: `/api/documentos/${c.documento.id}/resaltado?pagina=${e.pagina}&cita=${encodeURIComponent(e.cita)}` })).json();
      if (!r.verificada || r.cajas.length === 0) sinCaja++;
    }
    expect(sinCaja).toBe(0);
  });
});
