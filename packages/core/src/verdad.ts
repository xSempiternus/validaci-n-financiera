import { z } from "zod";
import { Cumple } from "./modelo.js";

/**
 * Verdad de terreno de un fixture con defectos sembrados: contra esto se mide recall y precisión
 * del comparador (fase 5) y de coherencia interna (fase 9). Se escribe a mano, nunca se genera.
 */
export const TipoDefecto = z.enum(["incumplimiento", "omision", "inconsistencia", "supuesto_no_declarado"]);

const CitaDoc = z.object({ pagina: z.number().int().positive(), cita: z.string().min(1) });

export const Defecto = z.object({
  id: z.string().regex(/^D\d{2}$/),
  tipo: TipoDefecto,
  /** Requisitos del dominio que el defecto afecta. Vacío solo si la regla es «coherencia-interna». */
  requisitos: z.array(z.string()),
  regla: z.enum(["requisito", "coherencia-interna"]).default("requisito"),
  /** Veredictos que se aceptan como correctos para esos requisitos. */
  aceptables: z.array(Cumple).min(1),
  descripcion: z.string().min(10),
  evidencias: z.array(CitaDoc).min(1),
}).refine((d) => d.regla === "coherencia-interna" || d.requisitos.length > 0, { message: "defecto de requisito sin requisitos" });

export const Control = z.object({
  requisito: z.string(),
  aceptables: z.array(Cumple).min(1),
  evidencias: z.array(CitaDoc).min(1),
});

export const Verdad = z.object({
  documento: z.object({ archivo: z.string(), sha256: z.string().regex(/^[0-9a-f]{64}$/) }),
  dominio: z.string(),
  nota: z.string().optional(),
  defectos: z.array(Defecto).min(1),
  controles: z.array(Control).default([]),
});
export type Verdad = z.infer<typeof Verdad>;
