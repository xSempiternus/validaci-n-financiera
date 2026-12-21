// Puro (sin dependencias de Node): lo usan la API, los exportes y el frontend.

export interface EvidenciaH { pagina: number; cita: string; documentoId?: string; verificada?: boolean; metodo?: string }
export interface VeredictoH { requisitoId: string; cumple: string; evidencias: EvidenciaH[]; observacion: string }
export interface IncoherenciaH { id: string; tipo: string; descripcion: string; evidencias: { pagina: number; cita: string }[]; citasVerificadas: boolean }
export interface RevisionH { estado: "aprobado" | "rechazado" | "pendiente"; nota: string; fecha?: string }

export interface Borrador {
  clave: string;
  tipo: "incumplimiento" | "observacion" | "coherencia";
  titulo: string;
  texto: string;
  requisitos: string[];
  evidencias: EvidenciaH[];
}

/**
 * Borradores de hallazgo: veredictos «No» / «Sí, con observaciones» con evidencia verificada,
 * más incoherencias internas con todas sus citas verificadas. Sin cita verificada no hay hallazgo.
 */
export function borradoresHallazgos(c: { consolidado: { veredictos: VeredictoH[]; incoherencias: IncoherenciaH[] } }): Borrador[] {
  const h: Borrador[] = [];
  for (const v of c.consolidado.veredictos) {
    const ev = v.evidencias.filter((e) => e.verificada);
    if (!ev.length || (v.cumple !== "No" && v.cumple !== "Sí, con observaciones")) continue;
    h.push({ clave: v.requisitoId, tipo: v.cumple === "No" ? "incumplimiento" : "observacion", titulo: v.requisitoId, texto: v.observacion, requisitos: [v.requisitoId], evidencias: ev });
  }
  for (const i of c.consolidado.incoherencias.filter((x) => x.citasVerificadas))
    h.push({ clave: `coh:${i.id}`, tipo: "coherencia", titulo: `Coherencia ${i.id}`, texto: i.descripcion, requisitos: [], evidencias: i.evidencias.map((e) => ({ ...e, verificada: true })) });
  return h;
}

/** Humano en el loop: solo los aprobados explícitamente pasan al informe. */
export function hallazgosAprobados<T extends { clave: string }>(borradores: T[], revisiones: Record<string, RevisionH>): (T & { nota: string })[] {
  return borradores.filter((b) => revisiones[b.clave]?.estado === "aprobado").map((b) => ({ ...b, nota: revisiones[b.clave]!.nota }));
}
