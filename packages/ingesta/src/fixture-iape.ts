import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

/**
 * IAPE FICTICIO de «Banco Austral Demo S.A.» (no existe) con defectos sembrados a propósito.
 * La verdad de terreno está escrita a mano en data/fixtures/iape-austral/verdad.yaml:
 * este archivo solo dibuja el documento. Todas las cifras son inventadas.
 *
 * Bloques: párrafo (se ajusta al ancho), título, o fila de tabla (celdas en columnas fijas).
 */
export type Bloque =
  | { t: "titulo"; texto: string }
  | { t: "parrafo"; texto: string }
  | { t: "fila"; celdas: string[]; negrita?: boolean };

export const COLUMNAS_TABLA = [56, 330, 450];

export const PAGINAS_IAPE: Bloque[][] = [
  [
    { t: "titulo", texto: "Banco Austral Demo S.A. (entidad ficticia)" },
    { t: "parrafo", texto: "Informe de Autoevaluación de Patrimonio Efectivo (IAPE) 2027" },
    { t: "parrafo", texto: "Documento de prueba. La entidad y todas las cifras son inventadas." },
    { t: "titulo", texto: "1. Resumen ejecutivo" },
    { t: "parrafo", texto: "El presente informe cubre al banco a nivel consolidado local y fue aprobado por el Directorio en sesión del 18 de marzo de 2027. La unidad responsable de su elaboración es la Gerencia de Riesgos." },
    { t: "parrafo", texto: "Conforme a la política interna del banco, el IAPE se remite a la CMF a más tardar el 31 de mayo de cada año." },
    { t: "parrafo", texto: "El objetivo interno de patrimonio efectivo es 11,0% de los activos ponderados por riesgo, nivel que el banco cumple holgadamente en el escenario base." },
  ],
  [
    { t: "titulo", texto: "2. Modelo de negocio y plan estratégico" },
    { t: "parrafo", texto: "El banco concentra su actividad en créditos comerciales a pymes y créditos de consumo en la zona sur del país. El plan estratégico 2027-2029, con un horizonte de tres años, fue aprobado por el Directorio y proyecta un crecimiento anual de colocaciones de 6%." },
    { t: "titulo", texto: "3. Perfil de riesgo" },
    { t: "parrafo", texto: "La Gerencia de Riesgos mantiene un inventario de riesgos que se actualiza cada año. Los riesgos materiales identificados son: crédito, mercado, operacional y concentración." },
    { t: "parrafo", texto: "Se consideran no materiales los riesgos reputacional, estratégico y de tasa de interés del libro de banca." },
    { t: "parrafo", texto: "El perfil de riesgo inherente de cada riesgo material se califica en tres niveles: Alto, Medio y Bajo." },
  ],
  [
    { t: "titulo", texto: "4. Marco de apetito por riesgo" },
    { t: "parrafo", texto: "El marco de apetito por riesgo es aprobado por el Gerente General y revisado cada dos años." },
    { t: "parrafo", texto: "El marco fija umbrales para cada riesgo material y un procedimiento semestral para mantenerlos actualizados." },
    { t: "titulo", texto: "5. Gobierno de la gestión de capital" },
    { t: "parrafo", texto: "La función de gestión de capital es revisada anualmente por Auditoría Interna, de forma independiente de las áreas de negocio y de la Gerencia de Riesgos." },
  ],
  [
    { t: "titulo", texto: "6. Capital necesario y planificación" },
    { t: "parrafo", texto: "Las fuentes y consumos de capital se estiman para un horizonte de dos años (2027 y 2028), consistente con el ciclo presupuestario del banco." },
    { t: "parrafo", texto: "Tabla 1. Capital necesario por riesgo material (miles de pesos)" },
    { t: "fila", celdas: ["Riesgo", "Capital necesario", "% del total"], negrita: true },
    { t: "fila", celdas: ["Riesgo de crédito", "820.000", "65,6%"] },
    { t: "fila", celdas: ["Riesgo de mercado", "145.000", "11,6%"] },
    { t: "fila", celdas: ["Riesgo operacional", "190.000", "15,2%"] },
    { t: "fila", celdas: ["Riesgo de concentración", "75.000", "6,0%"] },
    { t: "fila", celdas: ["Total capital necesario", "1.250.000", "100,0%"], negrita: true },
    { t: "fila", celdas: ["Objetivo interno (% de APR)", "10,5%", ""] },
  ],
  [
    { t: "titulo", texto: "7. Pruebas de tensión" },
    { t: "parrafo", texto: "Las pruebas de tensión se realizan anualmente con un escenario base y un escenario adverso. El escenario adverso supone una caída del PIB de 4% y un alza del desempleo hasta 11%." },
    { t: "parrafo", texto: "La PD estresada se calcula con un factor de 1,35 sobre la PD base." },
    { t: "parrafo", texto: "El escenario de tensión incorpora desde el inicio las acciones de mitigación previstas por la Gerencia." },
    { t: "parrafo", texto: "Se proyecta el índice de patrimonio efectivo sobre APR para cada año del horizonte." },
  ],
  [
    { t: "titulo", texto: "8. Riesgo de mercado en el libro de banca" },
    { t: "parrafo", texto: "Se consideran monedas significativas aquellas que superan el 10% de los activos o pasivos del libro de banca." },
    { t: "parrafo", texto: "El Directorio fija anualmente los límites a la medida de impacto en el margen de intereses (NII) y a la medida de impacto en el valor económico (EVE)." },
    { t: "parrafo", texto: "Los flujos sensibles a tasa se asignan a las 19 bandas temporales definidas en la norma." },
    { t: "parrafo", texto: "La parte estable de los depósitos a la vista se estima con datos de los últimos 3 años." },
    { t: "parrafo", texto: "Para los depósitos minoristas con relación operacional se usa una proporción estable de 95% y un vencimiento medio de 5 años." },
    { t: "parrafo", texto: "Tras las perturbaciones se aplica un piso de -2% a las tasas de todas las monedas." },
    { t: "parrafo", texto: "Para la medida de margen en CLP y CLF se aplica un único shock paralelo de 300 pb con una compensación de 50% entre exposiciones de signo opuesto." },
  ],
];

/**
 * Versión 2 (corregida) del mismo IAPE ficticio, para probar el seguimiento entre revisiones.
 * El banco corrige parte de lo observado, mejora un punto, empeora otro y cambia algo que antes cumplía.
 * Cada cambio reemplaza un texto que debe aparecer exactamente una vez en su página.
 * El resultado esperado del seguimiento está escrito a mano en data/fixtures/iape-austral/seguimiento-v2.yaml.
 */
export const CAMBIOS_V2: { pagina: number; antes: string; despues: string; motivo: string }[] = [
  { pagina: 1, antes: "Informe de Autoevaluación de Patrimonio Efectivo (IAPE) 2027", despues: "Informe de Autoevaluación de Patrimonio Efectivo (IAPE) 2027, versión 2 corregida", motivo: "identifica la versión" },
  { pagina: 1, antes: "a más tardar el 31 de mayo de cada año", despues: "a más tardar el 30 de abril de cada año", motivo: "D02 resuelto (III-01)" },
  { pagina: 3, antes: "aprobado por el Gerente General y revisado", despues: "aprobado por el Directorio y revisado", motivo: "D12 resuelto (II.3-02)" },
  { pagina: 4, antes: "1.250.000", despues: "1.230.000", motivo: "D09 resuelto: el total cuadra con las filas" },
  { pagina: 4, antes: "65,6%", despues: "66,7%", motivo: "D09: porcentajes sobre el total correcto" },
  { pagina: 4, antes: "11,6%", despues: "11,8%", motivo: "D09" },
  { pagina: 4, antes: "15,2%", despues: "15,4%", motivo: "D09" },
  { pagina: 4, antes: "6,0%", despues: "6,1%", motivo: "D09" },
  { pagina: 5, antes: "La PD estresada se calcula con un factor de 1,35 sobre la PD base.", despues: "La PD estresada se calcula con un factor de 1,35 sobre la PD base. El factor se estimó con un modelo satélite que relaciona la tasa de incumplimiento con el PIB y el desempleo (datos 2010-2026).", motivo: "D10 mejora (II.5.3-17): fundamento declarado, sin validación" },
  { pagina: 6, antes: "aquellas que superan el 10% de los activos", despues: "aquellas que superan el 5% de los activos", motivo: "D14 mejora (A1-04): umbral corregido" },
  { pagina: 6, antes: "con datos de los últimos 3 años", despues: "con datos de los últimos 5 años", motivo: "D05 resuelto (A1-15)" },
  { pagina: 6, antes: "El Directorio fija anualmente los límites", despues: "La Gerencia de Finanzas fija anualmente los límites", motivo: "A1-05 empeora: los límites ya no los fija el Directorio" },
  { pagina: 6, antes: "se asignan a las 19 bandas temporales definidas en la norma.", despues: "se asignan a 12 bandas temporales internas.", motivo: "A1-12 nuevo: deja de usar las 19 bandas de la norma" },
];

/** Páginas del IAPE en la versión pedida (1 = original con defectos sembrados; 2 = corregida). */
export function paginasIape(version: 1 | 2 = 1): Bloque[][] {
  if (version === 1) return PAGINAS_IAPE;
  const pags = structuredClone(PAGINAS_IAPE);
  for (const c of CAMBIOS_V2) {
    const textos = pags[c.pagina - 1]!.flatMap((b) => (b.t === "fila" ? b.celdas : [b.texto]));
    const n = textos.reduce((k, t) => k + t.split(c.antes).length - 1, 0);
    if (n !== 1) throw new Error(`cambio v2 «${c.antes}» aparece ${n} veces en la página ${c.pagina}`);
    for (const b of pags[c.pagina - 1]!) {
      if (b.t === "fila") b.celdas = b.celdas.map((x) => x.replace(c.antes, c.despues));
      else b.texto = b.texto.replace(c.antes, c.despues);
    }
  }
  return pags;
}

const X0 = 56;
const ANCHO = 595 - 2 * X0;
const Y0 = 770;
const TAM = 10;
const INTERLINEA = 15;
const fechaFija = new Date("2026-01-01T00:00:00Z");

function ajustar(texto: string, fuente: PDFFont, ancho: number): string[] {
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of texto.split(" ")) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (fuente.widthOfTextAtSize(prueba, TAM) > ancho && actual) {
      lineas.push(actual);
      actual = palabra;
    } else actual = prueba;
  }
  if (actual) lineas.push(actual);
  return lineas;
}

export async function generarIapeAustral(version: 1 | 2 = 1): Promise<Uint8Array> {
  const paginas = paginasIape(version);
  const pdf = await PDFDocument.create();
  pdf.setCreationDate(fechaFija);
  pdf.setModificationDate(fechaFija);
  pdf.setProducer("fixture-iape");
  pdf.setCreator("fixture-iape");
  pdf.setTitle(version === 1 ? "IAPE 2027 Banco Austral Demo (ficticio)" : "IAPE 2027 v2 corregida Banco Austral Demo (ficticio)");
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  paginas.forEach((bloques, k) => {
    const pag = pdf.addPage([595, 842]);
    let y = Y0;
    for (const b of bloques) {
      if (b.t === "fila") {
        b.celdas.forEach((c, j) => {
          if (c) pag.drawText(c, { x: COLUMNAS_TABLA[j]!, y, size: TAM, font: b.negrita ? negrita : normal, color: rgb(0, 0, 0) });
        });
        y -= INTERLINEA;
        continue;
      }
      const fuente = b.t === "titulo" ? negrita : normal;
      if (b.t === "titulo" && y !== Y0) y -= 6;
      for (const l of ajustar(b.texto, fuente, ANCHO)) {
        pag.drawText(l, { x: X0, y, size: TAM, font: fuente, color: rgb(0, 0, 0) });
        y -= INTERLINEA;
      }
      y -= 4;
    }
    pag.drawText(`Página ${k + 1} de ${paginas.length}`, { x: 480, y: 40, size: 8, font: normal, color: rgb(0.3, 0.3, 0.3) });
  });
  return pdf.save({ useObjectStreams: false });
}
