import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { parse } from "yaml";
import { cargarDominio, Verdad } from "@vf/core";
import { ingerirPdf, generarIapeAustral, type Pagina } from "@vf/ingesta";
import { verificarCita } from "@vf/verificador";
import { cargarRequisitos } from "../src/index.js";

const v = Verdad.parse(parse(readFileSync("data/fixtures/iape-austral/verdad.yaml", "utf8")));
const ids = new Set(cargarRequisitos(cargarDominio(`dominios/${v.dominio}`)).requisitos.map((r) => r.id));
let paginas: Pagina[];
let bytes: Buffer;
beforeAll(async () => {
  bytes = readFileSync(v.documento.archivo);
  paginas = (await ingerirPdf(bytes, "iape.pdf")).paginas;
});

const citas = () => [
  ...v.defectos.flatMap((d) => d.evidencias.map((e) => ({ id: d.id, ...e }))),
  ...v.controles.flatMap((c) => c.evidencias.map((e) => ({ id: c.requisito, ...e }))),
];

describe("fase 4: IAPE ficticio con defectos sembrados", () => {
  it("el PDF versionado es el que se genera y coincide con el sha256 de la verdad", async () => {
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(v.documento.sha256);
    expect(Buffer.from(await generarIapeAustral()).equals(bytes)).toBe(true);
  });

  it("≥10 defectos y los cuatro tipos presentes", () => {
    expect(v.defectos.length).toBeGreaterThanOrEqual(10);
    expect(new Set(v.defectos.map((d) => d.tipo))).toEqual(new Set(["incumplimiento", "omision", "inconsistencia", "supuesto_no_declarado"]));
    expect(new Set(v.defectos.map((d) => d.id)).size).toBe(v.defectos.length);
  });

  it("cada requisito citado existe en el dominio y no es a la vez defecto y control", () => {
    const enDefectos = v.defectos.flatMap((d) => d.requisitos);
    for (const r of [...enDefectos, ...v.controles.map((c) => c.requisito)]) expect(ids.has(r), r).toBe(true);
    for (const c of v.controles) expect(enDefectos, c.requisito).not.toContain(c.requisito);
  });

  it("cada evidencia (defectos y controles) se verifica en su página y solo en ella", () => {
    for (const c of citas()) {
      const r = verificarCita(paginas, { pagina: c.pagina, cita: c.cita });
      expect(r.estado, `${c.id} p${c.pagina}: ${c.cita}`).not.toBe("fallida");
      expect(r.paginasDondeAparece, c.id).toEqual([c.pagina]);
    }
  });

  it("D09: la suma de las filas de la Tabla 1 no cuadra con el total declarado (medido del PDF)", () => {
    const t = paginas[3]!.texto;
    const monto = (et: string) => Number(new RegExp(`${et} ([\\d.]+)`).exec(t)![1]!.replaceAll(".", ""));
    const suma = ["Riesgo de crédito", "Riesgo de mercado", "Riesgo operacional", "Riesgo de concentración"].map(monto).reduce((a, b) => a + b, 0);
    expect(suma).toBe(1_230_000);
    expect(monto("Total capital necesario")).toBe(1_250_000);
  });
});
