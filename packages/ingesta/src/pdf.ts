import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const FUENTES = join(dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json")), "standard_fonts") + "/";

export interface Caja { x: number; y: number; w: number; h: number }
export interface Fragmento extends Caja { id: string; inicio: number; fin: number; texto: string }
export interface Pagina { id: string; n: number; texto: string; fragmentos: Fragmento[]; ancho: number; alto: number }
export interface Seccion { id: string; numero: string; titulo: string; paginaInicio: number; paginaFin: number }
export interface DocumentoIngerido {
  id: string;
  nombre: string;
  tipo: "pdf";
  sha256: string;
  paginas: Pagina[];
  secciones: Seccion[];
  paginasSinTexto: number[];
}

export class ErrorSinTexto extends Error {
  constructor(nombre: string) {
    super(`«${nombre}» no tiene capa de texto (¿escaneado?). La ingesta no hace OCR en el MVP.`);
  }
}

// Títulos: «1. Texto», «2.1 Texto», «4.2.1 Texto», «II. TEXTO», «ANEXO 1» / «ANEXO N° 2».
const TITULO_NUM = /^((?:\d+\.)|(?:\d+(?:\.\d+){1,3}\.?))\s+(\p{Lu}.{0,90})$/u;
const TITULO_ROMANO = /^((?:X{0,3})(?:IX|IV|V?I{0,3}))\.\s+(\p{Lu}[\p{L}\s,()-]{3,90}\.?)$/u;
const TITULO_ANEXO = /^(ANEXO(?:\s+N°)?\s*\d+)\s*$/u;

/** Extrae texto por página con las cajas de cada fragmento. IDs estables: derivan del hash del archivo. */
export async function ingerirPdf(bytes: Uint8Array, nombre: string): Promise<DocumentoIngerido> {
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const id = `doc-${sha256.slice(0, 12)}`;
  const tarea = getDocument({ data: new Uint8Array(bytes), useSystemFonts: false, standardFontDataUrl: FUENTES, verbosity: 0 });
  const doc = await tarea.promise;
  const paginas: Pagina[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const p = await doc.getPage(n);
    const vp = p.getViewport({ scale: 1 });
    const tc = await p.getTextContent();
    let texto = "";
    const fragmentos: Fragmento[] = [];
    for (const it of tc.items) {
      if (!("str" in it)) continue;
      if (it.str) {
        const inicio = texto.length;
        texto += it.str;
        fragmentos.push({
          id: `${id}:p${n}:f${fragmentos.length}`,
          inicio,
          fin: texto.length,
          texto: it.str,
          x: it.transform[4],
          y: it.transform[5],
          w: it.width,
          h: it.height,
        });
      }
      if (it.hasEOL) texto += "\n";
    }
    paginas.push({ id: `${id}:p${n}`, n, texto, fragmentos, ancho: vp.width, alto: vp.height });
  }
  await tarea.destroy();

  const paginasSinTexto = paginas.filter((p) => !p.texto.trim()).map((p) => p.n);
  if (paginasSinTexto.length === paginas.length) throw new ErrorSinTexto(nombre);

  return { id, nombre, tipo: "pdf", sha256, paginas, secciones: indexarSecciones(id, paginas), paginasSinTexto };
}

function indexarSecciones(docId: string, paginas: Pagina[]): Seccion[] {
  const s: Seccion[] = [];
  for (const p of paginas)
    for (const linea of p.texto.split("\n")) {
      const l = linea.trim();
      const m = TITULO_NUM.exec(l) ?? TITULO_ROMANO.exec(l) ?? TITULO_ANEXO.exec(l);
      if (!m || !m[1]) continue;
      const titulo = (m[2] ?? m[1]).trim();
      // descarta filas de tabla y líneas de párrafo cortadas (los anexos terminan en número por diseño)
      if (!m[2]) {
        /* anexo */
      } else if (/[\d%]$/.test(titulo) || /[,;:]$/.test(titulo) || /^\p{Ll}/u.test(titulo)) continue;
      s.push({ id: `${docId}:s${s.length}`, numero: m[1].replace(/\.$/, ""), titulo, paginaInicio: p.n, paginaFin: p.n });
    }
  for (let k = 0; k < s.length; k++) s[k]!.paginaFin = k + 1 < s.length ? Math.max(s[k]!.paginaInicio, s[k + 1]!.paginaInicio) : paginas.length;
  return s;
}

/** Cajas de los fragmentos que cubren el rango [inicio, fin) del texto de la página: sirven para resaltar la cita. */
export function cajasDeRango(p: Pagina, inicio: number, fin: number): Caja[] {
  return p.fragmentos.filter((f) => f.inicio < fin && f.fin > inicio).map(({ x, y, w, h }) => ({ x, y, w, h }));
}
