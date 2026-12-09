import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

/**
 * Documento FICTICIO para probar la ingesta: «Banco Austral Demo S.A.» no existe.
 * Cada línea se dibuja en una posición conocida para poder comprobar páginas y cajas.
 */
export const PAGINAS_FIXTURE: string[][] = [
  [
    "Banco Austral Demo S.A. (entidad ficticia)",
    "Metodología de evaluación de suficiencia de capital",
    "Versión 1.0 de prueba",
    "1. Introducción",
    "Este documento describe la metodología interna usada para evaluar",
    "la suficiencia de capital del banco ficticio en un horizonte de tres años.",
    "1.1 Alcance",
    "El alcance comprende el riesgo de crédito de las carteras comercial y de consumo.",
  ],
  [
    "2. Pruebas de tensión",
    "El banco realiza pruebas de tensión trimes-",
    "trales sobre la cartera comercial, con un escenario base y dos esce-",
    "narios adversos definidos por la Gerencia de Riesgos.",
    "La PD estresada se calcula con un factor de 1,35 sobre la PD base.",
  ],
  [
    "3. Objetivo de capital",
    "El objetivo de capital interno es 10,5% de los activos ponderados por riesgo.",
    "La “definición de incumplimiento” corresponde a 90 días de mora.",
    "Los parámetros se recalibran anualmente — salvo eventos materiales.",
  ],
  [
    "4. Gobernanza",
    "El Directorio aprueba el informe de autoevaluación una vez al año.",
    "El banco no realiza pruebas de tensión inversas.",
  ],
];

export const Y0 = 760;
export const INTERLINEA = 18;
export const X0 = 56;

const fechaFija = new Date("2026-01-01T00:00:00Z");

export async function generarFixtureIngesta(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setCreationDate(fechaFija);
  pdf.setModificationDate(fechaFija);
  pdf.setProducer("fixture-ingesta");
  pdf.setCreator("fixture-ingesta");
  const fuente = await pdf.embedFont(StandardFonts.Helvetica);
  for (const lineas of PAGINAS_FIXTURE) {
    const pag = pdf.addPage([595, 842]);
    lineas.forEach((l, k) => pag.drawText(l, { x: X0, y: Y0 - k * INTERLINEA, size: 11, font: fuente, color: rgb(0, 0, 0) }));
  }
  return pdf.save({ useObjectStreams: false });
}

/** PDF que simula un escaneo: solo un rectángulo, sin capa de texto. */
export async function generarPdfSinTexto(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setCreationDate(fechaFija);
  pdf.setModificationDate(fechaFija);
  const pag = pdf.addPage([595, 842]);
  pag.drawRectangle({ x: 50, y: 50, width: 400, height: 600, color: rgb(0.8, 0.8, 0.8) });
  return pdf.save({ useObjectStreams: false });
}
