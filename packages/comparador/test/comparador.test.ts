import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { Verdad } from "@vf/core";
import { ingerirPdf, type Pagina } from "@vf/ingesta";
import { consolidar, medir, mismoPasaje } from "../src/index.js";

const v = Verdad.parse(parse(readFileSync("data/fixtures/iape-austral/verdad.yaml", "utf8")));
let pags: Pagina[];
beforeAll(async () => { pags = (await ingerirPdf(readFileSync(v.documento.archivo), "x.pdf")).paginas; });

/** Salidas sintéticas a partir de la verdad: un comparador «perfecto». */
function perfecto() {
  const items: unknown[] = [
    ...v.defectos.flatMap((d) => d.requisitos.map((id) => ({ requisitoId: id, cumple: d.aceptables[0], evidencias: d.evidencias, observacion: d.descripcion }))),
    ...v.controles.map((k) => ({ requisitoId: k.requisito, cumple: k.aceptables[0], evidencias: k.evidencias, observacion: "ok" })),
  ];
  const inc = v.defectos.filter((d) => d.regla === "coherencia-interna").map((d) => ({ id: d.id, tipo: "x", descripcion: d.descripcion, evidencias: d.evidencias }));
  const ids = [...new Set(items.map((i) => (i as { requisitoId: string }).requisitoId))];
  return { items, inc, ids };
}

describe("fase 5: comparador y medición", () => {
  it("comparador perfecto ⇒ recall 100%, precisión 100%", () => {
    const p = perfecto();
    const c = consolidar("doc", pags, p.ids, [{ grupo: "t", items: p.items }], p.inc);
    expect(c.citasFallidas).toEqual([]);
    expect(c.rechazados).toEqual([]);
    const m = medir(v, c);
    expect(m.recall).toBe(1);
    expect(m.precision).toBe(1);
  });

  it("un control marcado «No» cuenta como falso positivo y un defecto omitido baja el recall", () => {
    const p = perfecto();
    const items = p.items.map((i) => {
      const o = i as { requisitoId: string };
      if (o.requisitoId === "III-02") return { ...o, cumple: "No", evidencias: [], busquedaAusencia: "x" };
      if (o.requisitoId === "III-01") return { ...o, cumple: "Sí" };
      return o;
    });
    const m = medir(v, consolidar("doc", pags, p.ids, [{ grupo: "t", items }], p.inc));
    expect(m.falsosPositivos.map((f) => f.ref)).toEqual(["III-02"]);
    expect(m.defectos.find((d) => d.id === "D02")!.detectado).toBe(false);
    expect(m.recall).toBeCloseTo(13 / 14);
  });

  it("cita inventada ⇒ queda registrada y un «Sí» sin evidencia verificada se rechaza", () => {
    const c = consolidar("doc", pags, ["III-02"], [{ grupo: "t", items: [{ requisitoId: "III-02", cumple: "Sí", evidencias: [{ pagina: 1, cita: "aprobado por la junta de accionistas en abril" }], observacion: "x" }] }]);
    expect(c.citasFallidas).toHaveLength(1);
    expect(c.rechazados[0]!.motivo).toMatch(/evidencia verificada/);
    expect(c.veredictos).toEqual([]);
  });

  it("«No» sin evidencia ni búsqueda documentada se rechaza; faltantes y desconocidos se informan", () => {
    const c = consolidar("doc", pags, ["A", "B"], [{ grupo: "t", items: [{ requisitoId: "A", cumple: "No", evidencias: [], observacion: "x" }, { requisitoId: "Z", cumple: "Sí", evidencias: [], observacion: "x" }] }]);
    expect(c.rechazados.map((r) => r.requisitoId)).toEqual(["A"]);
    expect(c.desconocidos).toEqual(["Z"]);
    expect(c.faltantes).toEqual(["B"]); // A llegó pero quedó en rechazados
  });

  it("mismoPasaje: tolera recortes, distingue pasajes distintos", () => {
    expect(mismoPasaje("Total capital necesario 1.250.000", "Total capital necesario 1.250.000 100,0%")).toBe(true);
    expect(mismoPasaje("Objetivo interno (% de APR) 10,5%", "Total capital necesario 1.250.000 100,0%")).toBe(false);
  });
});
