/**
 * Normalización con mapa de posiciones: cada carácter del texto normalizado
 * recuerda su índice en el texto original, para poder resaltar la cita.
 *
 * Reglas (iguales para cita y página):
 *  - NFKC carácter a carácter (ligaduras ﬁ → fi, anchos, etc.).
 *  - Comillas tipográficas → " o '; guiones tipográficos → -.
 *  - Guion blando (U+00AD) se elimina.
 *  - Cualquier secuencia de espacios (incluye NBSP, tab, salto) → un espacio.
 *  - Guion de fin de línea entre letras: modo "unir" lo elimina (trimes-\ntrales → trimestrales),
 *    modo "conservar" lo mantiene sin el salto (pre-\naprobado → pre-aprobado).
 *  - Marcas combinantes se componen con la letra anterior.
 * No se cambian mayúsculas ni cifras: un número distinto nunca coincide.
 */
export type ModoGuion = "unir" | "conservar";

export interface TextoNormalizado {
  t: string;
  /** mapa[k] = índice en el original del carácter k de t */
  mapa: number[];
}

const COMILLA_DOBLE = /[“”„‟″«»]/u;
const COMILLA_SIMPLE = /[‘’‚‛′]/u;
const GUION = /[‐‑‒–—―−]/u;
const GUION_CORTE = /[-‐‑]/u;
const LETRA = /\p{L}/u;
const MARCA = /\p{M}/u;
const ESPACIO = /\s/u;

function mapearCaracter(c: string): string {
  if (COMILLA_DOBLE.test(c)) return '"';
  if (COMILLA_SIMPLE.test(c)) return "'";
  if (GUION.test(c)) return "-";
  return c.normalize("NFKC");
}

export function normalizar(raw: string, modo: ModoGuion = "unir"): TextoNormalizado {
  const out: string[] = [];
  const mapa: number[] = [];
  const push = (s: string, i: number) => {
    for (let k = 0; k < s.length; k++) {
      out.push(s[k]!);
      mapa.push(i);
    }
  };
  let i = 0;
  while (i < raw.length) {
    const c = raw[i]!;
    if (c === "­") {
      i++;
      continue;
    }
    if (GUION_CORTE.test(c)) {
      // ¿guion de fin de línea? letra antes, espacios con salto, letra después
      let j = i + 1;
      let salto = false;
      while (j < raw.length && ESPACIO.test(raw[j]!)) {
        if (raw[j] === "\n" || raw[j] === "\r") salto = true;
        j++;
      }
      const prev = out[out.length - 1];
      if (salto && prev && LETRA.test(prev) && j < raw.length && LETRA.test(raw[j]!)) {
        if (modo === "conservar") push("-", i);
        i = j;
        continue;
      }
      push("-", i);
      i++;
      continue;
    }
    if (ESPACIO.test(c)) {
      if (out.length && out[out.length - 1] !== " ") push(" ", i);
      i++;
      continue;
    }
    if (MARCA.test(c) && out.length) {
      const last = out[out.length - 1]!;
      const comp = (last + c).normalize("NFKC");
      if (comp.length === 1) {
        out[out.length - 1] = comp;
        i++;
        continue;
      }
    }
    // par sustituto: tomar el punto de código completo
    const cp = String.fromCodePoint(raw.codePointAt(i)!);
    push(mapearCaracter(cp), i);
    i += cp.length;
  }
  while (out.length && out[out.length - 1] === " ") {
    out.pop();
    mapa.pop();
  }
  return { t: out.join(""), mapa };
}
