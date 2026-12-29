// Puro (sin dependencias de Node): lo usan la API, los exportes y el frontend.
import { borradoresHallazgos, hallazgosAprobados, type EvidenciaH, type IncoherenciaH, type RevisionH, type VeredictoH } from "./hallazgos.js";

/**
 * Seguimiento entre dos revisiones del mismo marco (p. ej. el IAPE del año pasado contra el de este año,
 * o la versión corregida de un documento): qué pasó con cada observación anterior.
 *
 * Una observación existe cuando el veredicto es «No» o «Sí, con observaciones».
 * El estado se deduce solo de los dos veredictos; nada se infiere por similitud de texto.
 */
export const ESTADOS_SEGUIMIENTO = ["resuelta", "mejoro", "abierta", "empeoro", "nueva", "sin-observacion", "sin-comparacion"] as const;
export type EstadoSeguimiento = (typeof ESTADOS_SEGUIMIENTO)[number];

export const NOMBRE_ESTADO: Record<EstadoSeguimiento, string> = {
  resuelta: "Resuelta",
  mejoro: "Mejoró",
  abierta: "Sigue abierta",
  empeoro: "Empeoró",
  nueva: "Nueva",
  "sin-observacion": "Sin observación",
  "sin-comparacion": "Sin comparación",
};

export const DESCRIPCION_ESTADO: Record<EstadoSeguimiento, string> = {
  resuelta: "Tenía observación y ahora cumple («Sí» o «No aplica»).",
  mejoro: "Pasó de «No» a «Sí, con observaciones»: avanzó, pero queda algo por corregir.",
  abierta: "Mismo veredicto con observación en ambas revisiones.",
  empeoro: "Pasó de «Sí, con observaciones» a «No».",
  nueva: "Cumplía antes y ahora tiene observación.",
  "sin-observacion": "Sin observación en ninguna de las dos revisiones.",
  "sin-comparacion": "Falta el veredicto en una de las dos revisiones: no se compara.",
};

const conObservacion = (c: string) => c === "No" || c === "Sí, con observaciones";

/** Estado de un requisito a partir de su veredicto anterior y actual (null = sin veredicto). */
export function estadoSeguimiento(antes: string | null | undefined, ahora: string | null | undefined): EstadoSeguimiento {
  if (!antes || !ahora) return "sin-comparacion";
  const a = conObservacion(antes), b = conObservacion(ahora);
  if (!a && !b) return "sin-observacion";
  if (a && !b) return "resuelta";
  if (!a && b) return "nueva";
  if (antes === ahora) return "abierta";
  return antes === "No" ? "mejoro" : "empeoro";
}

export interface LadoSeguimiento { cumple: string; observacion: string; evidencias: EvidenciaH[] }
export interface FilaSeguimiento { requisitoId: string; estado: EstadoSeguimiento; antes: LadoSeguimiento | null; ahora: LadoSeguimiento | null }

export type EstadoHallazgoSeguido = "cerrado" | "pendiente" | "por-confirmar";
export interface HallazgoSeguido {
  clave: string; tipo: string; titulo: string; texto: string; requisitos: string[]; nota: string;
  evidenciasAntes: EvidenciaH[];
  estado: EstadoHallazgoSeguido;
  /** Por qué ese estado, en una frase. */
  motivo: string;
  /** Veredictos actuales de sus requisitos (o la incoherencia equivalente). */
  ahora: { requisitoId: string; cumple: string | null }[];
}

export type EstadoIncoherenciaSeguida = "cerrada" | "sigue" | "por-confirmar" | "nueva";
export interface IncoherenciaSeguida { estado: EstadoIncoherenciaSeguida; antes: IncoherenciaH | null; ahora: IncoherenciaH | null }

export interface CorridaSeguible {
  id: string;
  fecha: string;
  documento: { id: string; archivo?: string; nombre?: string; sha256?: string; paginas?: number };
  consolidado: { veredictos: VeredictoH[]; incoherencias: IncoherenciaH[] };
}

export interface Seguimiento {
  anterior: { id: string; fecha: string; documento: CorridaSeguible["documento"] };
  actual: { id: string; fecha: string; documento: CorridaSeguible["documento"] };
  filas: FilaSeguimiento[];
  conteo: Record<EstadoSeguimiento, number>;
  hallazgos: HallazgoSeguido[];
  incoherencias: IncoherenciaSeguida[];
}

const lado = (v?: VeredictoH): LadoSeguimiento | null => (v ? { cumple: v.cumple, observacion: v.observacion, evidencias: v.evidencias } : null);

/** Citas comparables: minúsculas, espacios colapsados, sin puntuación final. */
const clave = (s: string) => s.toLowerCase().replace(/\s+/g, " ").replace(/[.;:,]+$/, "").trim();

/**
 * Una incoherencia anterior «sigue» si en la revisión actual hay otra del mismo tipo que repite al menos
 * una de sus citas. Si hay del mismo tipo pero con otras citas, queda «por confirmar» (lo decide el revisor).
 * Si no hay ninguna del mismo tipo, se da por «cerrada»: el chequeo de coherencia actual no la volvió a encontrar.
 */
function seguirIncoherencias(antes: IncoherenciaH[], ahora: IncoherenciaH[]): IncoherenciaSeguida[] {
  const usadas = new Set<IncoherenciaH>();
  const r: IncoherenciaSeguida[] = antes.map((a) => {
    const citas = new Set(a.evidencias.map((e) => clave(e.cita)));
    const mismoTipo = ahora.filter((b) => b.tipo === a.tipo && !usadas.has(b));
    const igual = mismoTipo.find((b) => b.evidencias.some((e) => citas.has(clave(e.cita))));
    if (igual) { usadas.add(igual); return { estado: "sigue", antes: a, ahora: igual }; }
    if (mismoTipo.length) return { estado: "por-confirmar", antes: a, ahora: null };
    return { estado: "cerrada", antes: a, ahora: null };
  });
  for (const b of ahora) if (!usadas.has(b) && !r.some((x) => x.estado === "por-confirmar" && x.antes?.tipo === b.tipo)) r.push({ estado: "nueva", antes: null, ahora: b });
  return r;
}

/**
 * Compara dos corridas del mismo marco. `requisitos` fija el orden y el universo (los del marco).
 * Los hallazgos que se siguen son los APROBADOS en la revisión anterior: lo que el revisor ya firmó.
 */
export function compararCorridas(
  anterior: CorridaSeguible & { revisiones?: Record<string, RevisionH> },
  actual: CorridaSeguible,
  requisitos: string[],
): Seguimiento {
  const va = new Map(anterior.consolidado.veredictos.map((v) => [v.requisitoId, v]));
  const vb = new Map(actual.consolidado.veredictos.map((v) => [v.requisitoId, v]));
  const filas: FilaSeguimiento[] = requisitos.map((id) => {
    const a = va.get(id), b = vb.get(id);
    return { requisitoId: id, estado: estadoSeguimiento(a?.cumple, b?.cumple), antes: lado(a), ahora: lado(b) };
  });
  const conteo = Object.fromEntries(ESTADOS_SEGUIMIENTO.map((e) => [e, 0])) as Record<EstadoSeguimiento, number>;
  for (const f of filas) conteo[f.estado]++;

  const incoherencias = seguirIncoherencias(anterior.consolidado.incoherencias, actual.consolidado.incoherencias);
  const aprobados = hallazgosAprobados(borradoresHallazgos(anterior), anterior.revisiones ?? {});
  const hallazgos: HallazgoSeguido[] = aprobados.map((h) => {
    const base = { clave: h.clave, tipo: h.tipo, titulo: h.titulo, texto: h.texto, requisitos: h.requisitos, nota: h.nota, evidenciasAntes: h.evidencias };
    if (h.tipo === "coherencia") {
      const id = h.clave.replace(/^coh:/, "");
      const s = incoherencias.find((i) => i.antes?.id === id);
      const estado: EstadoHallazgoSeguido = s?.estado === "cerrada" ? "cerrado" : s?.estado === "sigue" ? "pendiente" : "por-confirmar";
      const motivo = estado === "cerrado" ? "El chequeo de coherencia actual no encontró una incoherencia de ese tipo."
        : estado === "pendiente" ? `Reaparece como ${s!.ahora!.id} con al menos una cita igual.`
        : "Hay una incoherencia del mismo tipo con otras citas: confírmalo a mano.";
      return { ...base, estado, motivo, ahora: [] };
    }
    const ahora = h.requisitos.map((r) => ({ requisitoId: r, cumple: vb.get(r)?.cumple ?? null }));
    const estado: EstadoHallazgoSeguido = ahora.some((x) => x.cumple === null) ? "por-confirmar"
      : ahora.every((x) => !conObservacion(x.cumple!)) ? "cerrado" : "pendiente";
    const motivo = estado === "cerrado" ? `Ahora: ${ahora.map((x) => `${x.requisitoId} «${x.cumple}»`).join(", ")}.`
      : estado === "pendiente" ? `Sigue con observación: ${ahora.filter((x) => conObservacion(x.cumple!)).map((x) => `${x.requisitoId} «${x.cumple}»`).join(", ")}.`
      : "La revisión actual no tiene veredicto para ese requisito.";
    return { ...base, estado, motivo, ahora };
  });

  const resumen = (c: CorridaSeguible) => ({ id: c.id, fecha: c.fecha, documento: c.documento });
  return { anterior: resumen(anterior), actual: resumen(actual), filas, conteo, hallazgos, incoherencias };
}
