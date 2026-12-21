import { describe, it, expect } from "vitest";
import { mkdtempSync, cpSync, existsSync } from "node:fs";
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
