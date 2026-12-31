import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { mapaNorma, parteDe, CLASES_MAPA, type SeccionCobertura } from "../src/index.js";

const raiz = new URL("../../../", import.meta.url);
const marco = parse(readFileSync(new URL("dominios/cmf-ran-21-13/requisitos.yaml", raiz), "utf8")) as { cobertura: SeccionCobertura[]; requisitos: { id: string; seccion: string }[] };
const demo = JSON.parse(readFileSync(new URL("data/corridas/2026-12-21-iape-austral/corrida.json", raiz), "utf8"));

describe("parteDe", () => {
  it.each([
    ["I. Objetivo interno de patrimonio efectivo", "I"], ["II.4.2.1 Principios de gestión", "II"], ["III.6 Análisis", "III"],
    ["IV. Revisión por la Comisión", "IV"], ["V. Disposiciones transitorias", "V"], ["Anexo 1 · Riesgo de mercado", "Anexo 1"], ["Política interna", "Otras"],
  ])("%s → %s", (s, p) => expect(parteDe(s)).toBe(p));
});

describe("mapa de la norma con la corrida de demostración (IAPE ficticio)", () => {
  const m = mapaNorma(marco.cobertura, marco.requisitos, demo.consolidado.veredictos);

  it("partes I a V y anexos, en el orden del marco, con títulos y páginas", () => {
    expect(m.partes.map((p) => p.parte)).toEqual(["I", "II", "III", "IV", "V", "Anexo 1", "Anexo 2", "Anexo 3"]);
    expect(m.partes[0]).toMatchObject({ titulo: "Objetivo interno de patrimonio efectivo", paginas: [1, 2] });
    expect(m.partes[1]).toMatchObject({ titulo: "Criterios del proceso de autoevaluación", paginas: [2, 9] });
    expect(m.partes[5]!.titulo).toBe("Riesgo de mercado en el libro de banca (RMLB)");
  });

  it("los totales cuadran con los 168 veredictos de la corrida, sin requisitos sin sección", () => {
    expect(m.sinSeccion).toEqual([]);
    expect(m.total).toBe(168);
    for (const k of ["No", "Sí, con observaciones", "Sí", "No aplica"] as const) expect(m.conteo[k]).toBe(demo.conteo[k]);
    expect(m.conteo["Sin veredicto"]).toBe(0);
    for (const p of m.partes) {
      expect(p.secciones.reduce((a, s) => a + s.total, 0)).toBe(p.total);
      expect(CLASES_MAPA.reduce((a, k) => a + p.conteo[k], 0)).toBe(p.total);
    }
  });

  it("conteos por parte contra los veredictos de la demo", () => {
    const p = (x: string) => m.partes.find((y) => y.parte === x)!;
    expect(p("II").conteo).toMatchObject({ No: 57, "Sí, con observaciones": 11, "Sí": 3, "No aplica": 1 });
    expect(p("II").conObservacion).toBe(68);
    expect(p("Anexo 3").conteo.No).toBe(6);
    expect(p("IV").conteo["No aplica"]).toBe(1);
  });

  it("la sección «no exigible» queda a la vista con su razón y sin requisitos", () => {
    const v = m.partes.find((x) => x.parte === "V")!.secciones[0]!;
    expect(v).toMatchObject({ estado: "no exigible", total: 0 });
    expect(v.nota).toMatch(/No impone obligaciones/);
  });

  it("la sección con más «No» es el Anexo 1 (24) y luego II.5.3 Pruebas de tensión (17)", () => {
    const orden = m.partes.flatMap((x) => x.secciones).sort((a, b) => b.conteo.No - a.conteo.No);
    expect(orden.slice(0, 2).map((s) => [s.seccion.slice(0, 7), s.conteo.No])).toEqual([["Anexo 1", 24], ["II.5.3 ", 17]]);
  });
});

describe("mapa de la norma: casos borde", () => {
  const cob: SeccionCobertura[] = [{ seccion: "I. Uno", paginas: [1, 1], estado: "cubierta" }, { seccion: "I.1 Sub", paginas: [2, 3], estado: "cubierta" }];
  it("sin veredicto cuenta aparte; nunca se rellena", () => {
    const m = mapaNorma(cob, [{ id: "R1", seccion: "I. Uno" }, { id: "R2", seccion: "I.1 Sub" }], [{ requisitoId: "R1", cumple: "No" }]);
    expect(m.partes[0]!.conteo).toMatchObject({ No: 1, "Sin veredicto": 1 });
    expect(m.partes[0]!.paginas).toEqual([1, 3]);
  });
  it("un veredicto fuera de la escala no se cuela (ni «Parcial»)", () => {
    const m = mapaNorma(cob, [{ id: "R1", seccion: "I. Uno" }], [{ requisitoId: "R1", cumple: "Parcial" }]);
    expect(m.conteo["Sin veredicto"]).toBe(1);
  });
  it("un requisito con sección fuera de la cobertura queda en sinSeccion, no se reparte", () => {
    const m = mapaNorma(cob, [{ id: "R9", seccion: "IX. Otra" }], []);
    expect(m.sinSeccion).toEqual(["R9"]);
    expect(m.total).toBe(0);
  });
});
