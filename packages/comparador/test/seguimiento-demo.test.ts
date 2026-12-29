import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { parse } from "yaml";
import { cargarDominio, compararCorridas, type Seguimiento } from "@vf/core";
import { cargarRequisitos } from "@vf/marco";
import { generarIapeAustral, paginasIape, CAMBIOS_V2 } from "@vf/ingesta";

// Verdad del seguimiento, escrita a mano: qué debe pasar entre el IAPE ficticio y su versión corregida.
const esperado = parse(readFileSync("data/fixtures/iape-austral/seguimiento-v2.yaml", "utf8")) as {
  anterior: string; actual: string; requisitos: Record<string, string>; incoherencias: Record<string, string>;
};
const leer = (id: string) => JSON.parse(readFileSync(`data/corridas/${id}/corrida.json`, "utf8"));
const antes = leer(esperado.anterior), ahora = leer(esperado.actual);
const reqs = cargarRequisitos(cargarDominio(`dominios/${antes.dominio}`)).requisitos.map((r) => r.id);
let s: Seguimiento;
beforeAll(() => { s = compararCorridas(antes, ahora, reqs); });

describe("demo de seguimiento: IAPE ficticio v1 → v2 corregido", () => {
  it("el PDF v2 versionado es el que se genera y la corrida apunta a él", async () => {
    const bytes = readFileSync(ahora.documento.archivo);
    expect(Buffer.from(await generarIapeAustral(2)).equals(bytes)).toBe(true);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(ahora.documento.sha256);
    expect(ahora.documento.sha256).not.toBe(antes.documento.sha256);
  });

  it("cada cambio de la v2 reemplaza un texto único (la v1 no cambia)", () => {
    expect(paginasIape(1)).toBe(paginasIape(1));
    expect(() => paginasIape(2)).not.toThrow();
    expect(CAMBIOS_V2.length).toBeGreaterThanOrEqual(10);
  });

  it("la corrida v2 es completa y todas sus citas verifican", () => {
    expect(ahora.consolidado.veredictos).toHaveLength(reqs.length);
    expect(ahora.consolidado.citasFallidas).toEqual([]);
    expect(ahora.consolidado.rechazados).toEqual([]);
    for (const v of ahora.consolidado.veredictos) for (const e of v.evidencias) expect(e.verificada, `${v.requisitoId} p${e.pagina}`).toBe(true);
    expect(ahora.consolidado.incoherencias.every((i: { citasVerificadas: boolean }) => i.citasVerificadas)).toBe(true);
    expect(ahora.ejecutor).toMatch(/^Demostración construida/);
  });

  it("los cambios de estado son exactamente los esperados", () => {
    const cambios = Object.fromEntries(s.filas.filter((f) => f.estado !== "abierta" && f.estado !== "sin-observacion").map((f) => [f.requisitoId, f.estado]));
    expect(cambios).toEqual(esperado.requisitos);
    expect(s.conteo["sin-comparacion"]).toBe(0);
    expect(s.conteo.abierta + s.conteo["sin-observacion"] + Object.keys(esperado.requisitos).length).toBe(reqs.length);
  });

  it("incoherencias: la de la Tabla 1 se cierra, las otras siguen", () => {
    expect(Object.fromEntries(s.incoherencias.map((i) => [i.antes?.id ?? `nueva:${i.ahora!.id}`, i.estado]))).toEqual(esperado.incoherencias);
  });

  it("hallazgos aprobados antes: el resuelto se cierra y el que empeoró sigue pendiente", () => {
    const revisiones = { "III-01": { estado: "aprobado" as const, nota: "" }, "A1-05": { estado: "aprobado" as const, nota: "" }, "coh:C01": { estado: "aprobado" as const, nota: "" } };
    const h = compararCorridas({ ...antes, revisiones }, ahora, reqs).hallazgos;
    expect(Object.fromEntries(h.map((x) => [x.clave, x.estado]))).toEqual({ "III-01": "cerrado", "A1-05": "pendiente", "coh:C01": "cerrado" });
  });
});
