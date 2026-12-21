import { describe, it, expect } from "vitest";
import { mkdtempSync, cpSync, existsSync, readFileSync } from "node:fs";
import type { Llamador } from "@vf/agentes";
import { borradoresHallazgos } from "@vf/core";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
    expect((await a.inject({ method: "GET", url: `/api/corridas/${id}/exportar/informe.docx` })).json().error).toMatch(/Quedan 77/);
    for (const h of borradoresHallazgos(c)) await a.inject({ method: "POST", url: `/api/corridas/${id}/revisiones`, payload: { clave: h.clave, estado: h.clave === "II.3-02" ? "aprobado" : "rechazado" } });
    const w = await a.inject({ method: "GET", url: `/api/corridas/${id}/exportar/informe.docx` });
    expect(w.statusCode).toBe(200);
    expect(w.rawPayload.subarray(0, 2).toString()).toBe("PK");
  });

  it("sin llamador no ejecuta (no hay endpoint autorizado)", async () => {
    const a = crearApp({ dirWeb: null });
    expect((await a.inject({ method: "GET", url: "/api/config" })).json().agentes.disponible).toBe(false);
    expect((await a.inject({ method: "POST", url: `/api/corridas/${CORRIDA}/ejecutar` })).statusCode).toBe(409);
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
