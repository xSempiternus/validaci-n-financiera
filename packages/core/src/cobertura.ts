// Puro (sin dependencias de Node): lo usan la API, los exportes y el frontend.

/**
 * Mapa de la norma: los veredictos de una corrida agrupados por sección del marco
 * (la `cobertura` de requisitos.yaml), para ver de un vistazo dónde se concentran los incumplimientos.
 *
 * Solo cuenta: no infiere nada. Un requisito sin veredicto cuenta como «Sin veredicto»;
 * un requisito cuya sección no está en la cobertura queda en `sinSeccion` (no se reparte en otra).
 */
export const CLASES_MAPA = ["No", "Sí, con observaciones", "Sí", "No aplica", "Sin veredicto"] as const;
export type ClaseMapa = (typeof CLASES_MAPA)[number];

export interface SeccionCobertura { seccion: string; paginas: [number, number]; estado: "cubierta" | "no exigible"; razon?: string; nota?: string }
export interface RequisitoMapa { id: string; seccion: string }
export interface VeredictoMapa { requisitoId: string; cumple: string }

export interface FilaMapa {
  seccion: string;
  paginas: [number, number];
  estado: SeccionCobertura["estado"];
  /** Razón de «no exigible» o nota de la cobertura. */
  nota: string | null;
  /** Requisitos de la sección, en el orden del marco, con su veredicto. */
  requisitos: { id: string; cumple: ClaseMapa }[];
  conteo: Record<ClaseMapa, number>;
  total: number;
  /** «No» + «Sí, con observaciones». */
  conObservacion: number;
}

export interface ParteMapa {
  /** Código de la parte: «I», «II»… o «Anexo 1». */
  parte: string;
  titulo: string;
  paginas: [number, number];
  secciones: FilaMapa[];
  conteo: Record<ClaseMapa, number>;
  total: number;
  conObservacion: number;
}

export interface MapaNorma {
  partes: ParteMapa[];
  conteo: Record<ClaseMapa, number>;
  total: number;
  /** Requisitos cuya sección no aparece en la cobertura (error del marco: se muestran aparte, no se reparten). */
  sinSeccion: string[];
}

const vacio = (): Record<ClaseMapa, number> => ({ No: 0, "Sí, con observaciones": 0, "Sí": 0, "No aplica": 0, "Sin veredicto": 0 });
const clase = (c: string | undefined): ClaseMapa => ((CLASES_MAPA as readonly string[]).includes(c ?? "") && c !== "Sin veredicto" ? (c as ClaseMapa) : "Sin veredicto");
const sumar = (a: Record<ClaseMapa, number>, b: Record<ClaseMapa, number>) => { for (const k of CLASES_MAPA) a[k] += b[k]; };
const conObs = (c: Record<ClaseMapa, number>) => c.No + c["Sí, con observaciones"];

/** Parte a la que pertenece una sección: «II.4.2.1 …» → «II»; «Anexo 1 · …» → «Anexo 1». */
export function parteDe(seccion: string): string {
  const m = /^(Anexo\s+\d+|[IVXLC]+)(?=[.\s·]|$)/.exec(seccion.trim());
  return m ? m[1]!.replace(/\s+/, " ") : "Otras";
}

/** Título de una parte: la sección que es la parte misma (p. ej. «I. Objetivo…»), sin el código. */
const tituloDe = (parte: string, secciones: SeccionCobertura[]) => {
  const re = new RegExp(`^${parte}\\s*[.·]\\s+`);
  const propia = secciones.find((s) => re.test(s.seccion));
  return propia ? propia.seccion.replace(re, "") : parte;
};

export function mapaNorma(cobertura: readonly SeccionCobertura[], requisitos: readonly RequisitoMapa[], veredictos: readonly VeredictoMapa[]): MapaNorma {
  const vs = new Map(veredictos.map((v) => [v.requisitoId, v.cumple]));
  const filas = new Map<string, FilaMapa>();
  for (const s of cobertura)
    filas.set(s.seccion, { seccion: s.seccion, paginas: s.paginas, estado: s.estado, nota: s.razon ?? s.nota ?? null, requisitos: [], conteo: vacio(), total: 0, conObservacion: 0 });
  const sinSeccion: string[] = [];
  for (const r of requisitos) {
    const f = filas.get(r.seccion);
    if (!f) { sinSeccion.push(r.id); continue; }
    const c = clase(vs.get(r.id));
    f.requisitos.push({ id: r.id, cumple: c });
    f.conteo[c]++;
    f.total++;
  }
  const partes = new Map<string, ParteMapa>();
  for (const s of cobertura) {
    const f = filas.get(s.seccion)!;
    f.conObservacion = conObs(f.conteo);
    const p = parteDe(s.seccion);
    let x = partes.get(p);
    if (!x) partes.set(p, (x = { parte: p, titulo: tituloDe(p, cobertura.filter((c) => parteDe(c.seccion) === p)), paginas: [...s.paginas], secciones: [], conteo: vacio(), total: 0, conObservacion: 0 }));
    x.secciones.push(f);
    x.paginas = [Math.min(x.paginas[0], s.paginas[0]), Math.max(x.paginas[1], s.paginas[1])];
    sumar(x.conteo, f.conteo);
    x.total += f.total;
  }
  const conteo = vacio();
  for (const p of partes.values()) { p.conObservacion = conObs(p.conteo); sumar(conteo, p.conteo); }
  return { partes: [...partes.values()], conteo, total: requisitos.length - sinSeccion.length, sinSeccion };
}
