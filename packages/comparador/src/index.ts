import { z } from "zod";
import { Cumple, Veredicto, type Verdad } from "@vf/core";
import { verificarCita, normalizar, type PaginaTexto } from "@vf/verificador";

/**
 * Comparador (fase 5): consolida lo que entregan los agentes especialistas y de coherencia,
 * verifica cada cita por código y mide contra la verdad de terreno de un fixture.
 * Ningún veredicto se corrige en silencio: lo que no pasa las reglas queda en `rechazados`.
 */

const CitaDoc = z.object({ pagina: z.number().int().positive(), cita: z.string() });

export const SalidaEspecialista = z.object({
  requisitoId: z.string(),
  cumple: Cumple,
  evidencias: z.array(CitaDoc),
  observacion: z.string(),
  busquedaAusencia: z.string().nullable().default(null),
  supuestos: z.array(z.string()).default([]),
});
export type SalidaEspecialista = z.infer<typeof SalidaEspecialista>;

export const Incoherencia = z.object({
  id: z.string(),
  tipo: z.string(),
  descripcion: z.string(),
  evidencias: z.array(CitaDoc).min(1),
});
export type Incoherencia = z.infer<typeof Incoherencia>;

export interface VeredictoConsolidado extends Veredicto {
  grupo: string;
  supuestos: string[];
}

export interface Consolidado {
  veredictos: VeredictoConsolidado[];
  rechazados: { requisitoId: string; grupo: string; motivo: string }[];
  faltantes: string[];
  desconocidos: string[];
  duplicados: string[];
  citasFallidas: { requisitoId: string; pagina: number; cita: string; motivo: string }[];
  incoherencias: (Incoherencia & { citasVerificadas: boolean })[];
}

export function consolidar(
  documentoId: string,
  paginas: PaginaTexto[],
  requisitosIds: string[],
  salidas: { grupo: string; items: unknown[] }[],
  incoherencias: unknown[] = [],
): Consolidado {
  const r: Consolidado = { veredictos: [], rechazados: [], faltantes: [], desconocidos: [], duplicados: [], citasFallidas: [], incoherencias: [] };
  const conocidos = new Set(requisitosIds);
  const vistos = new Set<string>();
  for (const { grupo, items } of salidas) {
    for (const bruto of items) {
      const p = SalidaEspecialista.safeParse(bruto);
      if (!p.success) {
        r.rechazados.push({ requisitoId: String((bruto as { requisitoId?: unknown })?.requisitoId ?? "?"), grupo, motivo: `formato: ${p.error.issues[0]?.message}` });
        continue;
      }
      const s = p.data;
      if (!conocidos.has(s.requisitoId)) { r.desconocidos.push(s.requisitoId); continue; }
      if (vistos.has(s.requisitoId)) { r.duplicados.push(s.requisitoId); continue; }
      vistos.add(s.requisitoId);
      const evidencias = s.evidencias.map((e, k) => {
        const v = verificarCita(paginas, e);
        if (!v.verificada) r.citasFallidas.push({ requisitoId: s.requisitoId, ...e, motivo: v.motivo ?? "fallida" });
        return { id: `${documentoId}:${s.requisitoId}:e${k}`, documentoId, ...e, verificada: v.verificada, metodo: v.estado };
      });
      const v = Veredicto.safeParse({ requisitoId: s.requisitoId, cumple: s.cumple, evidencias, observacion: s.observacion, busquedaAusencia: s.busquedaAusencia });
      if (!v.success) { r.rechazados.push({ requisitoId: s.requisitoId, grupo, motivo: v.error.issues[0]?.message ?? "inválido" }); continue; }
      r.veredictos.push({ ...v.data, grupo, supuestos: s.supuestos });
    }
  }
  r.faltantes = requisitosIds.filter((id) => !vistos.has(id));
  for (const bruto of incoherencias) {
    const p = Incoherencia.safeParse(bruto);
    if (!p.success) continue;
    const ok = p.data.evidencias.every((e) => verificarCita(paginas, e).verificada);
    r.incoherencias.push({ ...p.data, citasVerificadas: ok });
  }
  return r;
}

// ── Medición contra la verdad de terreno ────────────────────────────────────

const tokens = (s: string) => new Set(normalizar(s).t.toLowerCase().split(/[^\p{L}\p{N},.%-]+/u).filter((t) => t.length > 1));
/** Dos citas se refieren al mismo pasaje si comparten ≥60% de los términos de la más corta. */
export function mismoPasaje(a: string, b: string): boolean {
  const A = tokens(a), B = tokens(b);
  const menor = Math.min(A.size, B.size);
  if (!menor) return false;
  let comun = 0;
  for (const t of A) if (B.has(t)) comun++;
  return comun / menor >= 0.6;
}

export interface Metricas {
  recall: number;
  precision: number;
  exactitudEvaluados: number;
  defectos: { id: string; tipo: string; requisitos: string[]; detectado: boolean; obtenido: string; esperado: string[] }[];
  controles: { requisito: string; correcto: boolean; obtenido: string; esperado: string[] }[];
  verdaderosPositivos: number;
  falsosPositivos: { tipo: "control" | "incoherencia"; ref: string; detalle: string }[];
  noEvaluados: { total: number; porVeredicto: Record<string, number> };
}

const NEGATIVO = new Set(["No", "Sí, con observaciones"]);

export function medir(verdad: Verdad, c: Consolidado): Metricas {
  const porReq = new Map(c.veredictos.map((v) => [v.requisitoId, v]));
  const incVerif = c.incoherencias.filter((i) => i.citasVerificadas);
  const usadas = new Set<string>();

  const defectos = verdad.defectos.map((d) => {
    if (d.regla === "coherencia-interna") {
      const hit = incVerif.find((i) => d.evidencias.every((ev) => i.evidencias.some((e) => e.pagina === ev.pagina && mismoPasaje(e.cita, ev.cita))));
      if (hit) usadas.add(hit.id);
      return { id: d.id, tipo: d.tipo, requisitos: [], detectado: !!hit, obtenido: hit ? `incoherencia ${hit.id}` : "no detectada", esperado: ["incoherencia"] };
    }
    const obtenidos = d.requisitos.map((id) => porReq.get(id)?.cumple ?? "sin veredicto");
    const detectado = obtenidos.some((o) => (d.aceptables as string[]).includes(o));
    return { id: d.id, tipo: d.tipo, requisitos: d.requisitos, detectado, obtenido: obtenidos.join(" / "), esperado: d.aceptables };
  });

  const controles = verdad.controles.map((k) => {
    const o = porReq.get(k.requisito)?.cumple ?? "sin veredicto";
    return { requisito: k.requisito, correcto: (k.aceptables as string[]).includes(o), obtenido: o, esperado: k.aceptables };
  });

  // Una incoherencia que apunta al mismo pasaje que la evidencia de un defecto sembrado (de cualquier tipo)
  // corrobora ese defecto: no es falso positivo, aunque no sea el defecto de coherencia buscado.
  const corrobora = (i: Incoherencia) =>
    verdad.defectos.some((d) => d.evidencias.some((ev) => i.evidencias.some((e) => e.pagina === ev.pagina && mismoPasaje(e.cita, ev.cita))));
  const falsosPositivos: Metricas["falsosPositivos"] = [
    ...controles.filter((k) => !k.correcto && NEGATIVO.has(k.obtenido)).map((k) => ({ tipo: "control" as const, ref: k.requisito, detalle: `marcado «${k.obtenido}» y cumple` })),
    ...incVerif
      .filter((i) => !usadas.has(i.id) && !corrobora(i))
      .map((i) => ({ tipo: "incoherencia" as const, ref: i.id, detalle: i.descripcion })),
  ];
  const vp = defectos.filter((d) => d.detectado).length;
  const evaluados = new Set([...verdad.defectos.flatMap((d) => d.requisitos), ...verdad.controles.map((k) => k.requisito)]);
  const resto = c.veredictos.filter((v) => !evaluados.has(v.requisitoId));
  const porVeredicto: Record<string, number> = {};
  for (const v of resto) porVeredicto[v.cumple] = (porVeredicto[v.cumple] ?? 0) + 1;

  const aciertosReq = defectos.filter((d) => d.requisitos.length && d.detectado).length + controles.filter((k) => k.correcto).length;
  const totalReq = defectos.filter((d) => d.requisitos.length).length + controles.length;
  return {
    recall: vp / verdad.defectos.length,
    precision: vp + falsosPositivos.length ? vp / (vp + falsosPositivos.length) : 1,
    exactitudEvaluados: totalReq ? aciertosReq / totalReq : 1,
    defectos,
    controles,
    verdaderosPositivos: vp,
    falsosPositivos,
    noEvaluados: { total: resto.length, porVeredicto },
  };
}
