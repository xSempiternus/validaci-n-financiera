import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { cargarDominio, type Dominio } from "@vf/core";
import { ingerirPdf, type Pagina } from "@vf/ingesta";
import { cargarRequisitos, auditarMarco, type ArchivoRequisitos } from "../src/index.js";

let d: Dominio, a: ArchivoRequisitos, paginas: Pagina[];
beforeAll(async () => {
  d = cargarDominio("dominios/cmf-ran-21-13");
  a = cargarRequisitos(d);
  paginas = (await ingerirPdf(readFileSync(d.marco.archivo!), "ran-21-13.pdf")).paginas;
});
const clon = () => structuredClone(a);

describe("fase 3: requisitos del RAN 21-13", () => {
  it("criterio: 100% de citas verificadas, cobertura total, familias válidas, sin duplicados", () => {
    const inf = auditarMarco(d, a, paginas);
    expect(inf.citasFallidas).toEqual([]);
    expect(inf.observacionesFallidas).toEqual([]);
    expect(inf.paginasSinCobertura).toEqual([]);
    expect(inf.seccionesCubiertasSinRequisitos).toEqual([]);
    expect(inf.familiasInvalidas).toEqual([]);
    expect(inf.idsDuplicados).toEqual([]);
    expect(inf.ok).toBe(true);
    expect(inf.totalRequisitos).toBeGreaterThan(100);
  });
  it("cada familia del dominio tiene requisitos", () => {
    const inf = auditarMarco(d, a, paginas);
    for (const e of d.especialistas) expect(inf.porFamilia[e.id], e.id).toBeGreaterThan(0);
  });
});

describe("fase 3: el auditor detecta errores sembrados (mutaciones)", () => {
  it("cifra alterada en una cita", () => {
    const m = clon();
    const r = m.requisitos.find((x) => x.id === "I-08")!;
    r.cita = r.cita.replace("3 años", "5 años");
    const inf = auditarMarco(d, m, paginas);
    expect(inf.citasFallidas.map((f) => f.id)).toEqual(["I-08"]);
    expect(inf.ok).toBe(false);
  });
  it("página equivocada (informa la correcta)", () => {
    const m = clon();
    const r = m.requisitos.find((x) => x.id === "III-01")!;
    r.pagina = 11;
    const f = auditarMarco(d, m, paginas).citasFallidas.find((x) => x.id === "III-01")!;
    expect(f.resultado.motivo).toBe("pagina_incorrecta");
    expect(f.resultado.paginasDondeAparece).toEqual([10]);
  });
  it("familia inexistente", () => {
    const m = clon();
    m.requisitos[0]!.familia = "liquidez";
    expect(auditarMarco(d, m, paginas).familiasInvalidas).toHaveLength(1);
  });
  it("sección eliminada de la cobertura deja páginas sin cubrir", () => {
    const m = clon();
    m.cobertura = m.cobertura.filter((c) => !c.seccion.startsWith("Anexo 1"));
    expect(auditarMarco(d, m, paginas).paginasSinCobertura).toEqual([16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27]);
  });
  it("sección cubierta sin requisitos", () => {
    const m = clon();
    m.requisitos = m.requisitos.filter((r) => r.seccion !== "II.6 Control interno");
    expect(auditarMarco(d, m, paginas).seccionesCubiertasSinRequisitos).toEqual(["II.6 Control interno"]);
  });
  it("ID duplicado", () => {
    const m = clon();
    m.requisitos.push({ ...m.requisitos[0]! });
    expect(auditarMarco(d, m, paginas).idsDuplicados).toEqual([m.requisitos[0]!.id]);
  });
  it("requisito con página fuera del rango de su sección", () => {
    const m = clon();
    const r = m.requisitos.find((x) => x.id === "A2-01")!;
    r.seccion = "II.6 Control interno";
    expect(auditarMarco(d, m, paginas).requisitosFueraDeRango.map((x) => x.id)).toEqual(["A2-01"]);
  });
  it("paráfrasis de la norma se rechaza", () => {
    const m = clon();
    m.requisitos.find((x) => x.id === "III-01")!.cita = "el IAPE debe enviarse a la CMF antes del 30 de abril de cada año";
    expect(auditarMarco(d, m, paginas).citasFallidas.map((f) => f.id)).toEqual(["III-01"]);
  });
});
