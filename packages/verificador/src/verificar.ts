import { normalizar, type ModoGuion } from "./normalizar.js";

export interface PaginaTexto {
  /** número de página, desde 1 */
  n: number;
  /** texto tal como lo extrajo la ingesta */
  texto: string;
}

export type Motivo = "no_encontrada" | "pagina_incorrecta" | "cita_muy_corta" | "pagina_inexistente";

export interface ResultadoVerificacion {
  estado: "exacta" | "normalizada" | "fallida";
  verificada: boolean;
  motivo?: Motivo;
  pagina: number;
  /** páginas donde la cita sí aparece (informativo; nunca aprueba sola) */
  paginasDondeAparece: number[];
  /** rango [inicio, fin) en el texto original de la página */
  rango?: { inicio: number; fin: number };
}

export interface OpcionesVerificacion {
  /** caracteres mínimos (sin espacios) de la cita normalizada */
  largoMinimo?: number;
}

const PALABRA = /[\p{L}\p{N}]/u;
const esPalabra = (c: string | undefined) => c !== undefined && PALABRA.test(c);

/** Busca q en t exigiendo que no corte palabras ni cifras en los extremos. */
function buscarConBordes(t: string, q: string): number {
  let desde = 0;
  while (true) {
    const k = t.indexOf(q, desde);
    if (k < 0) return -1;
    const antesOk = !(esPalabra(t[k - 1]) && esPalabra(q[0]));
    const despuesOk = !(esPalabra(t[k + q.length]) && esPalabra(q[q.length - 1]));
    if (antesOk && despuesOk) return k;
    desde = k + 1;
  }
}

type Coincidencia = { estado: "exacta" | "normalizada"; inicio: number; fin: number };

/** Normalizar una página es lo caro; se memoiza (función pura). Tope de tamaño para no crecer sin límite. */
const cache = new Map<string, ReturnType<typeof normalizar>>();
function normalizarPagina(texto: string, modo: ModoGuion) {
  const clave = modo + "\u0000" + texto;
  let r = cache.get(clave);
  if (!r) {
    if (cache.size > 2000) cache.clear();
    r = normalizar(texto, modo);
    cache.set(clave, r);
  }
  return r;
}

function buscarEnPagina(texto: string, cita: string): Coincidencia | null {
  const k = buscarConBordes(texto, cita);
  if (k >= 0) return { estado: "exacta", inicio: k, fin: k + cita.length };
  for (const modo of ["unir", "conservar"] as ModoGuion[]) {
    const p = normalizarPagina(texto, modo);
    const q = normalizar(cita, modo).t;
    if (!q) continue;
    const j = buscarConBordes(p.t, q);
    if (j >= 0) return { estado: "normalizada", inicio: p.mapa[j]!, fin: p.mapa[j + q.length - 1]! + 1 };
  }
  return null;
}

/**
 * Verifica que `cita` exista en la página indicada (coincidencia exacta o normalizada).
 * La similitud semántica nunca aprueba.
 */
export function verificarCita(
  paginas: PaginaTexto[],
  ev: { pagina: number; cita: string },
  op: OpcionesVerificacion = {},
): ResultadoVerificacion {
  const largoMinimo = op.largoMinimo ?? 15;
  const base = { pagina: ev.pagina, paginasDondeAparece: [] as number[] };
  const fallida = (motivo: Motivo, extra: Partial<ResultadoVerificacion> = {}): ResultadoVerificacion => ({
    ...base,
    estado: "fallida",
    verificada: false,
    motivo,
    ...extra,
  });

  if (normalizar(ev.cita).t.replace(/ /g, "").length < largoMinimo) return fallida("cita_muy_corta");

  const pag = paginas.find((p) => p.n === ev.pagina);
  const enOtras = paginas.filter((p) => p.n !== ev.pagina && buscarEnPagina(p.texto, ev.cita)).map((p) => p.n);
  if (!pag) return fallida("pagina_inexistente", { paginasDondeAparece: enOtras });

  const m = buscarEnPagina(pag.texto, ev.cita);
  if (!m) return fallida(enOtras.length ? "pagina_incorrecta" : "no_encontrada", { paginasDondeAparece: enOtras });
  return {
    ...base,
    estado: m.estado,
    verificada: true,
    paginasDondeAparece: [ev.pagina, ...enOtras],
    rango: { inicio: m.inicio, fin: m.fin },
  };
}
