import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { ingerirPdf, cajasDeRango, generarFixtureIngesta, generarPdfSinTexto, PAGINAS_FIXTURE, Y0, INTERLINEA, ErrorSinTexto, type DocumentoIngerido } from "../src/index.js";
import { verificarCita } from "@vf/verificador";

let doc: DocumentoIngerido;
beforeAll(async () => {
  doc = await ingerirPdf(await generarFixtureIngesta(), "metodologia-banco-austral-demo.pdf");
});

describe("ingesta PDF: fixture ficticio", () => {
  it("n° de páginas extraídas = n° real", () => expect(doc.paginas.length).toBe(PAGINAS_FIXTURE.length));

  it("cada línea conocida aparece en su página (100%)", () => {
    PAGINAS_FIXTURE.forEach((lineas, k) => {
      for (const l of lineas) expect(doc.paginas[k]!.texto, `p${k + 1}: ${l}`).toContain(l);
    });
  });

  it("misma entrada ⇒ mismos IDs (dos corridas)", async () => {
    const otro = await ingerirPdf(await generarFixtureIngesta(), "otro-nombre.pdf");
    expect(otro.id).toBe(doc.id);
    expect(otro.paginas.flatMap((p) => p.fragmentos.map((f) => f.id))).toEqual(doc.paginas.flatMap((p) => p.fragmentos.map((f) => f.id)));
    expect(otro.secciones).toEqual(doc.secciones);
  });

  it("índice de secciones", () => {
    expect(doc.secciones.map((s) => [s.numero, s.titulo, s.paginaInicio])).toEqual([
      ["1", "Introducción", 1],
      ["1.1", "Alcance", 1],
      ["2", "Pruebas de tensión", 2],
      ["3", "Objetivo de capital", 3],
      ["4", "Gobernanza", 4],
    ]);
  });

  it("PDF sin capa de texto ⇒ error explícito", async () => {
    await expect(ingerirPdf(await generarPdfSinTexto(), "escaneado.pdf")).rejects.toBeInstanceOf(ErrorSinTexto);
  });

  it("cita con guion de fin de línea se verifica y se resalta en las 2 líneas correctas", () => {
    const cita = "pruebas de tensión trimestrales sobre la cartera comercial";
    const r = verificarCita(doc.paginas, { pagina: 2, cita });
    expect(r.verificada).toBe(true);
    const cajas = cajasDeRango(doc.paginas[1]!, r.rango!.inicio, r.rango!.fin);
    expect(cajas.map((c) => c.y)).toEqual([Y0 - INTERLINEA, Y0 - 2 * INTERLINEA]);
  });

  it("cita verdadera con página equivocada se rechaza", () => {
    const r = verificarCita(doc.paginas, { pagina: 1, cita: "El banco no realiza pruebas de tensión inversas." });
    expect(r.verificada).toBe(false);
    expect(r.paginasDondeAparece).toEqual([4]);
  });
});

describe("ingesta PDF: RAN capítulo 21-13 (PDF oficial entregado)", () => {
  let ran: DocumentoIngerido;
  beforeAll(async () => {
    ran = await ingerirPdf(readFileSync("data/normas/ran-21-13.pdf"), "ran-21-13.pdf");
  });
  it("31 páginas, todas con texto, hash registrado", () => {
    expect(ran.paginas.length).toBe(31);
    expect(ran.paginasSinTexto).toEqual([]);
    expect(ran.sha256).toBe("bfaf6fc61b25ba80b77abf9c258d15bc1650489f195d67d8bb2d5d1361e5c121");
  });
  it("encabezado de hoja y circular por página", () => {
    expect(ran.paginas[0]!.texto).toContain("EVALUACIÓN DE LA SUFICIENCIA DE PATRIMONIO EFECTIVO DE");
    expect(ran.paginas[0]!.texto).toContain("Circular N°2.365 / 08.07.2025 por Resolución N°6801");
  });
  it("citas reales de la norma se verifican en su página (cruzan saltos de línea)", () => {
    const casos: [number, string][] = [
      [2, "todas las componentes del objetivo interno de patrimonio efectivo deben establecerse respecto del horizonte prospectivo de 3 años"],
      [2, "Informe de Autoevaluación de Patrimonio Efectivo (en adelante IAPE)"],
      [1, "que corresponden a 8% y los requerimientos adicionales para bancos sistémicos"],
    ];
    for (const [pagina, cita] of casos) expect(verificarCita(ran.paginas, { pagina, cita }).verificada, cita).toBe(true);
  });
  it("cifra alterada de la norma se rechaza", () => {
    expect(verificarCita(ran.paginas, { pagina: 2, cita: "respecto del horizonte prospectivo de 5 años" }).verificada).toBe(false);
  });
  it("detecta capítulos I–V y anexos 1–3", () => {
    const n = ran.secciones.map((s) => s.numero);
    for (const x of ["I", "II", "III", "IV", "V", "ANEXO 1", "ANEXO N° 2", "ANEXO 3"]) expect(n, x).toContain(x);
  });
});
