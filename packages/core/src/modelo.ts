import { z } from "zod";

/** Veredictos permitidos. Nunca «Parcial». */
export const CUMPLE = ["Sí", "Sí, con observaciones", "No", "No aplica"] as const;
export const Cumple = z.enum(CUMPLE);

export const Documento = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  tipo: z.enum(["pdf", "docx", "xlsx"]),
  version: z.string().nullable(),
  paginas: z.number().int().positive(),
  sha256: z.string().length(64),
});

export const Requisito = z.object({
  id: z.string().min(1),
  dominio: z.string().min(1),
  seccion: z.string().min(1),
  familia: z.string().min(1),
  /** Columna «Resumen» de la matriz: redacción del agente. */
  resumen: z.string().min(1),
  /** Columna «Qué revisar» de la matriz. */
  queRevisar: z.string().min(1),
  /** Evidencia en el propio marco de referencia (página y cita literal). */
  evidenciaMarco: z.lazy(() => EvidenciaEntrada),
});

/** Lo que entrega un agente: aún no verificado. */
export const EvidenciaEntrada = z.object({
  documentoId: z.string().min(1),
  pagina: z.number().int().positive(),
  cita: z.string().min(1),
});

export const MetodoVerificacion = z.enum(["exacta", "normalizada", "fallida"]);

export const Evidencia = EvidenciaEntrada.extend({
  id: z.string().min(1),
  verificada: z.boolean(),
  metodo: MetodoVerificacion,
});

export const Veredicto = z
  .object({
    requisitoId: z.string().min(1),
    cumple: Cumple,
    evidencias: z.array(Evidencia),
    observacion: z.string(),
    /** Obligatoria si cumple = «No»: qué se buscó y dónde. */
    busquedaAusencia: z.string().nullable(),
  })
  .superRefine((v, ctx) => {
    const verificadas = v.evidencias.filter((e) => e.verificada).length;
    if ((v.cumple === "Sí" || v.cumple === "Sí, con observaciones") && verificadas === 0)
      ctx.addIssue({ code: "custom", message: "Un «Sí» exige al menos una evidencia verificada" });
    if (v.cumple === "No" && verificadas === 0 && !v.busquedaAusencia?.trim())
      ctx.addIssue({ code: "custom", message: "Un «No» sin evidencia exige documentar la búsqueda" });
  });

export const Hallazgo = z
  .object({
    id: z.string().min(1),
    ambito: z.string().min(1),
    pruebaId: z.string().min(1),
    descripcion: z.string().min(1),
    recomendacion: z.string().min(1),
    /** Valor de la escala del dominio o «pendiente» si no hay escala. */
    severidad: z.string().min(1),
    evidencias: z.array(Evidencia),
    estado: z.enum(["borrador", "aprobado"]),
  })
  .refine((h) => h.evidencias.some((e) => e.verificada), {
    message: "Sin evidencia verificada no hay hallazgo",
  });

export const Supuesto = z.object({
  id: z.string().min(1),
  etapa: z.string().min(1),
  queFalta: z.string().min(1),
  supuestoUsado: z.string().min(1),
  porQue: z.string().min(1),
  alternativa: z.string().min(1),
  efecto: z.string().min(1),
});

export const PruebaPlan = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  aplica: z.boolean(),
  estado: z.enum(["pendiente", "en curso", "hecha", "no aplica"]),
  documentadaEn: z.string().nullable(),
});

export type Documento = z.infer<typeof Documento>;
export type Requisito = z.infer<typeof Requisito>;
export type EvidenciaEntrada = z.infer<typeof EvidenciaEntrada>;
export type Evidencia = z.infer<typeof Evidencia>;
export type Veredicto = z.infer<typeof Veredicto>;
export type Hallazgo = z.infer<typeof Hallazgo>;
export type Supuesto = z.infer<typeof Supuesto>;
export type PruebaPlan = z.infer<typeof PruebaPlan>;
