import { sqliteTable, text, integer, primaryKey } from "drizzle-orm/sqlite-core";

export const documento = sqliteTable("documento", {
  id: text("id").primaryKey(),
  nombre: text("nombre").notNull(),
  tipo: text("tipo", { enum: ["pdf", "docx", "xlsx"] }).notNull(),
  version: text("version"),
  paginas: integer("paginas").notNull(),
  sha256: text("sha256").notNull().unique(),
  rol: text("rol", { enum: ["marco", "revisado"] }).notNull(),
});

export const pagina = sqliteTable("pagina", {
  id: text("id").primaryKey(),
  documentoId: text("documento_id").notNull().references(() => documento.id),
  n: integer("n").notNull(),
  texto: text("texto").notNull(),
  fragmentosJson: text("fragmentos_json").notNull(),
});

export const encargo = sqliteTable("encargo", {
  id: text("id").primaryKey(),
  dominio: text("dominio").notNull(),
  marcoId: text("marco_id").notNull().references(() => documento.id),
  documentoId: text("documento_id").notNull().references(() => documento.id),
  creado: text("creado").notNull(),
});

export const requisito = sqliteTable("requisito", {
  id: text("id").primaryKey(),
  encargoId: text("encargo_id").notNull().references(() => encargo.id),
  seccion: text("seccion").notNull(),
  texto: text("texto").notNull(),
  queRevisar: text("que_revisar").notNull(),
  familia: text("familia").notNull(),
  evidenciaMarcoId: text("evidencia_marco_id").references(() => evidencia.id),
});

export const evidencia = sqliteTable("evidencia", {
  id: text("id").primaryKey(),
  documentoId: text("documento_id").notNull().references(() => documento.id),
  pagina: integer("pagina").notNull(),
  cita: text("cita").notNull(),
  verificada: integer("verificada", { mode: "boolean" }).notNull(),
  metodo: text("metodo", { enum: ["exacta", "normalizada", "fallida"] }).notNull(),
  motivo: text("motivo"),
  cajasJson: text("cajas_json"),
});

export const veredicto = sqliteTable("veredicto", {
  requisitoId: text("requisito_id").primaryKey().references(() => requisito.id),
  cumple: text("cumple", { enum: ["Sí", "Sí, con observaciones", "No", "No aplica"] }).notNull(),
  observacion: text("observacion").notNull(),
  busquedaAusencia: text("busqueda_ausencia"),
});

export const veredictoEvidencia = sqliteTable(
  "veredicto_evidencia",
  { requisitoId: text("requisito_id").notNull().references(() => veredicto.requisitoId), evidenciaId: text("evidencia_id").notNull().references(() => evidencia.id) },
  (t) => [primaryKey({ columns: [t.requisitoId, t.evidenciaId] })],
);

export const hallazgo = sqliteTable("hallazgo", {
  id: text("id").primaryKey(),
  encargoId: text("encargo_id").notNull().references(() => encargo.id),
  ambito: text("ambito").notNull(),
  pruebaId: text("prueba_id").notNull(),
  descripcion: text("descripcion").notNull(),
  recomendacion: text("recomendacion").notNull(),
  severidad: text("severidad").notNull(),
  estado: text("estado", { enum: ["borrador", "aprobado"] }).notNull().default("borrador"),
  aprobadoPor: text("aprobado_por"),
  aprobadoEn: text("aprobado_en"),
});

export const hallazgoEvidencia = sqliteTable(
  "hallazgo_evidencia",
  { hallazgoId: text("hallazgo_id").notNull().references(() => hallazgo.id), evidenciaId: text("evidencia_id").notNull().references(() => evidencia.id) },
  (t) => [primaryKey({ columns: [t.hallazgoId, t.evidenciaId] })],
);

export const supuesto = sqliteTable("supuesto", {
  id: text("id").primaryKey(),
  encargoId: text("encargo_id").notNull().references(() => encargo.id),
  etapa: text("etapa").notNull(),
  queFalta: text("que_falta").notNull(),
  supuestoUsado: text("supuesto_usado").notNull(),
  porQue: text("por_que").notNull(),
  alternativa: text("alternativa").notNull(),
  efecto: text("efecto").notNull(),
});

export const pruebaPlan = sqliteTable("prueba_plan", {
  id: text("id").primaryKey(),
  encargoId: text("encargo_id").notNull().references(() => encargo.id),
  nombre: text("nombre").notNull(),
  aplica: integer("aplica", { mode: "boolean" }).notNull(),
  estado: text("estado", { enum: ["pendiente", "en curso", "hecha", "no aplica"] }).notNull(),
  documentadaEn: text("documentada_en"),
});

/** Auditoría: cada llamada a un agente. */
export const corrida = sqliteTable("corrida", {
  id: text("id").primaryKey(),
  encargoId: text("encargo_id").references(() => encargo.id),
  agente: text("agente").notNull(),
  modelo: text("modelo").notNull(),
  entradaSha256: text("entrada_sha256").notNull(),
  salidaJson: text("salida_json").notNull(),
  ts: text("ts").notNull(),
});
