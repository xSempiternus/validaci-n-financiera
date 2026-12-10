/**
 * Taxonomía de riesgos del núcleo: qué agrupa «riesgo financiero» en esta plataforma.
 * Propuesta ajustable por el usuario. Cada dominio declara qué riesgos cubre su marco
 * (`riesgos` en dominio.yaml); los no cubiertos requieren otro marco de referencia.
 */
export const TAXONOMIA = [
  { id: "credito", grupo: "financiero", nombre: "Crédito y contraparte", descripcion: "Pérdida por incumplimiento o deterioro de deudores y contrapartes (PD, LGD, EAD)." },
  { id: "concentracion", grupo: "financiero", nombre: "Concentración", descripcion: "Exposiciones relevantes a un deudor, grupo, sector o factor común." },
  { id: "mercado", grupo: "financiero", nombre: "Mercado (negociación)", descripcion: "Pérdida por movimientos de tasas, monedas y precios en posiciones de negociación." },
  { id: "tasa-libro-banca", grupo: "financiero", nombre: "Tasa en el libro de banca (RMLB)", descripcion: "Impacto de tasas, reajustes y spreads en margen y valor económico del libro de banca." },
  { id: "liquidez", grupo: "financiero", nombre: "Liquidez", descripcion: "Incapacidad de cumplir obligaciones o de liquidar activos sin pérdida relevante." },
  { id: "operacional", grupo: "no financiero", nombre: "Operacional", descripcion: "Fallas de procesos, personas, sistemas o eventos externos, incluido fraude y legal." },
  { id: "tecnologico-ciber", grupo: "no financiero", nombre: "Tecnológico y ciberseguridad", descripcion: "Fallas o ataques sobre sistemas e información." },
  { id: "modelo", grupo: "no financiero", nombre: "Modelo", descripcion: "Decisiones erradas por modelos mal especificados, mal usados o mal implementados." },
  { id: "estrategico-negocio", grupo: "no financiero", nombre: "Estratégico y de modelo de negocio", descripcion: "Decisiones estratégicas desalineadas o incapacidad de adaptarse al entorno." },
  { id: "reputacional", grupo: "no financiero", nombre: "Reputacional", descripcion: "Pérdida de confianza de clientes, acreedores o mercado." },
  { id: "cumplimiento", grupo: "no financiero", nombre: "Cumplimiento normativo", descripcion: "Sanciones o pérdidas por incumplir normas o regulación." },
  { id: "climatico-ambiental", grupo: "no financiero", nombre: "Climático y ambiental", descripcion: "Riesgos físicos y de transición asociados al clima." },
] as const;

export type RiesgoId = (typeof TAXONOMIA)[number]["id"];
export const RIESGOS = TAXONOMIA.map((r) => r.id) as [RiesgoId, ...RiesgoId[]];

/** Riesgos de la taxonomía que el marco del dominio cubre y los que quedan sin marco. */
export function coberturaRiesgos(riesgosDominio: readonly string[]) {
  const set = new Set(riesgosDominio);
  return {
    cubiertos: TAXONOMIA.filter((r) => set.has(r.id)).map((r) => r.id),
    sinMarco: TAXONOMIA.filter((r) => !set.has(r.id)).map((r) => r.id),
  };
}
