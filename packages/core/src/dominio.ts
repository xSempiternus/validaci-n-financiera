import { readFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { RIESGOS } from "./taxonomia.js";

const Escala = z.object({ niveles: z.array(z.object({ nombre: z.string().min(1), definicion: z.string().min(1) })).min(1) });

export const Dominio = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  nombre: z.string().min(1),
  marco: z.object({
    tipo: z.enum(["norma", "estandar", "politica", "criterios"]),
    emisor: z.string().nullable(),
    referencia: z.string().nullable(),
    archivo: z.string().nullable(),
    version: z.string().nullable(),
    sha256: z.string().length(64).nullable(),
  }),
  /** Sector de la organización revisada: el núcleo es el mismo para todos. */
  sector: z.enum(["banca", "caja-compensacion", "salud", "seguros", "software", "startup", "empresa", "sector-publico", "otro"]).default("otro"),
  /** Riesgos de la taxonomía del núcleo que cubre el marco (con su fuente en el marco). */
  riesgos: z.array(z.object({ id: z.enum(RIESGOS), fuente: z.string().min(1) })).default([]),
  /** Riesgos propios del sector que el núcleo no tiene (p. ej. «clinico» en salud), con su fuente en el marco. */
  riesgos_sector: z
    .array(z.object({ id: z.string().regex(/^[a-z0-9-]+$/), nombre: z.string().min(1), descripcion: z.string().min(1), fuente: z.string().min(1) }))
    .default([])
    .refine((rs) => rs.every((r) => !(RIESGOS as readonly string[]).includes(r.id)), { message: "un riesgo de sector no puede repetir un id del núcleo" }),
  especialistas: z.array(z.object({ id: z.string().min(1), nombre: z.string().min(1), prompt: z.string().min(1) })),
  escala_severidad: z.string().nullable(),
  plantilla_plan: z.string().nullable(),
  plantilla_informe: z.string().nullable(),
});
export type Dominio = z.infer<typeof Dominio> & { dir: string; escala: z.infer<typeof Escala> | null };

/** Carga y valida un paquete de dominio. Falla si un prompt de especialista no existe. */
export function cargarDominio(dir: string): Dominio {
  const abs = resolve(dir);
  const d = Dominio.parse(parse(readFileSync(join(abs, "dominio.yaml"), "utf8")));
  for (const e of d.especialistas)
    if (!existsSync(join(abs, e.prompt))) throw new Error(`Falta el prompt del especialista ${e.id}: ${e.prompt}`);
  const escala = d.escala_severidad ? Escala.parse(parse(readFileSync(join(abs, d.escala_severidad), "utf8"))) : null;
  return { ...d, dir: abs, escala };
}

/** Severidad solo desde la escala entregada; sin escala, «pendiente». */
export function validarSeveridad(d: Dominio, severidad: string): string {
  if (!d.escala) return "pendiente";
  if (!d.escala.niveles.some((n) => n.nombre === severidad))
    throw new Error(`Severidad «${severidad}» no existe en la escala del dominio ${d.id}`);
  return severidad;
}
