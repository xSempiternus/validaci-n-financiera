import { describe, it, expect } from "vitest";
import { compararCorridas, estadoSeguimiento, ESTADOS_SEGUIMIENTO, type CorridaSeguible } from "../src/index.js";

const ev = (cita: string, pagina = 1) => ({ pagina, cita, verificada: true });
const v = (requisitoId: string, cumple: string, cita = `cita ${requisitoId}`) => ({ requisitoId, cumple, evidencias: [ev(cita)], observacion: `obs ${requisitoId}` });
const corrida = (id: string, veredictos: ReturnType<typeof v>[], incoherencias: CorridaSeguible["consolidado"]["incoherencias"] = []): CorridaSeguible =>
  ({ id, fecha: `${id}T00:00:00Z`, documento: { id: `doc-${id}` }, consolidado: { veredictos, incoherencias } });
const inc = (id: string, tipo: string, ...citas: string[]) => ({ id, tipo, descripcion: `${tipo} ${id}`, evidencias: citas.map((c) => ({ pagina: 4, cita: c })), citasVerificadas: true });

describe("estado de seguimiento por requisito", () => {
  const casos: [string | null, string | null, string][] = [
    ["No", "Sí", "resuelta"], ["Sí, con observaciones", "No aplica", "resuelta"],
    ["No", "Sí, con observaciones", "mejoro"],
    ["No", "No", "abierta"], ["Sí, con observaciones", "Sí, con observaciones", "abierta"],
    ["Sí, con observaciones", "No", "empeoro"],
    ["Sí", "No", "nueva"], ["No aplica", "Sí, con observaciones", "nueva"],
    ["Sí", "Sí", "sin-observacion"], ["Sí", "No aplica", "sin-observacion"],
    [null, "No", "sin-comparacion"], ["No", null, "sin-comparacion"],
  ];
  for (const [a, b, e] of casos) it(`${a ?? "—"} → ${b ?? "—"} = ${e}`, () => expect(estadoSeguimiento(a, b)).toBe(e));
  it("nunca devuelve un estado fuera de la lista (ni «Parcial»)", () => {
    const vs = ["Sí", "Sí, con observaciones", "No", "No aplica", null];
    for (const a of vs) for (const b of vs) expect(ESTADOS_SEGUIMIENTO).toContain(estadoSeguimiento(a, b));
  });
});

describe("compararCorridas", () => {
  const antes = corrida("2027", [v("R1", "No"), v("R2", "Sí, con observaciones"), v("R3", "Sí"), v("R4", "No"), v("R5", "No")],
    [inc("C01", "suma_no_cuadra", "Total 1.250.000"), inc("C02", "cifra_distinta", "11,0%", "10,5%"), inc("C03", "contradiccion", "no material")]);
  const ahora = corrida("2028", [v("R1", "Sí"), v("R2", "No"), v("R3", "No"), v("R4", "Sí, con observaciones")],
    [inc("C07", "cifra_distinta", "10,5% "), inc("C08", "contradiccion", "otra cosa"), inc("C09", "fecha_distinta", "31 de mayo")]);
  const reqs = ["R1", "R2", "R3", "R4", "R5", "R6"];

  it("clasifica cada requisito del marco, en su orden, y cuenta", () => {
    const s = compararCorridas(antes, ahora, reqs);
    expect(s.filas.map((f) => [f.requisitoId, f.estado])).toEqual([
      ["R1", "resuelta"], ["R2", "empeoro"], ["R3", "nueva"], ["R4", "mejoro"], ["R5", "sin-comparacion"], ["R6", "sin-comparacion"],
    ]);
    expect(s.conteo).toMatchObject({ resuelta: 1, empeoro: 1, nueva: 1, mejoro: 1, abierta: 0, "sin-comparacion": 2 });
    expect(Object.values(s.conteo).reduce((a, b) => a + b, 0)).toBe(reqs.length);
    expect(s.filas[0]!.antes).toMatchObject({ cumple: "No", evidencias: [{ cita: "cita R1" }] });
    expect(s.filas[5]!.antes).toBeNull();
  });

  it("incoherencias: cerrada si no hay del mismo tipo, sigue si repite una cita, por confirmar si cambian las citas", () => {
    const s = compararCorridas(antes, ahora, reqs);
    const por = (id: string) => s.incoherencias.find((i) => i.antes?.id === id);
    expect(por("C01")?.estado).toBe("cerrada");
    expect(por("C02")).toMatchObject({ estado: "sigue", ahora: { id: "C07" } });
    expect(por("C03")?.estado).toBe("por-confirmar");
    // C08 no se reporta como nueva: es candidata de C03, que queda por confirmar.
    expect(s.incoherencias.filter((i) => i.estado === "nueva").map((i) => i.ahora!.id)).toEqual(["C09"]);
  });

  it("solo sigue los hallazgos APROBADOS de la revisión anterior", () => {
    const sinRevisiones = compararCorridas(antes, ahora, reqs);
    expect(sinRevisiones.hallazgos).toEqual([]);
    const revisiones = {
      R1: { estado: "aprobado" as const, nota: "levantar" }, R2: { estado: "aprobado" as const, nota: "" },
      R4: { estado: "rechazado" as const, nota: "" }, R5: { estado: "aprobado" as const, nota: "" },
      "coh:C01": { estado: "aprobado" as const, nota: "" }, "coh:C02": { estado: "aprobado" as const, nota: "" }, "coh:C03": { estado: "aprobado" as const, nota: "" },
    };
    const s = compararCorridas({ ...antes, revisiones }, ahora, reqs);
    const est = Object.fromEntries(s.hallazgos.map((h) => [h.clave, h.estado]));
    expect(est).toEqual({ R1: "cerrado", R2: "pendiente", R5: "por-confirmar", "coh:C01": "cerrado", "coh:C02": "pendiente", "coh:C03": "por-confirmar" });
    expect(s.hallazgos.find((h) => h.clave === "R1")).toMatchObject({ nota: "levantar", ahora: [{ requisitoId: "R1", cumple: "Sí" }] });
    expect(s.hallazgos.find((h) => h.clave === "coh:C02")!.motivo).toContain("C07");
  });

  it("sin evidencia verificada no hubo hallazgo antes, aunque esté aprobado", () => {
    const sinCita = corrida("2027", [{ requisitoId: "R1", cumple: "No", evidencias: [{ pagina: 1, cita: "x", verificada: false }], observacion: "" }]);
    const s = compararCorridas({ ...sinCita, revisiones: { R1: { estado: "aprobado", nota: "" } } }, ahora, ["R1"]);
    expect(s.hallazgos).toEqual([]);
    expect(s.filas[0]!.estado).toBe("resuelta");
  });
});
