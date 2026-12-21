/**
 * Taxonomía de riesgos del núcleo, para CUALQUIER organización (banco, caja de compensación, hospital,
 * empresa de software, startup, proyecto). Es una propuesta ajustable por el usuario.
 *
 * - Cada dominio declara qué riesgos cubre su marco de referencia (`riesgos` en dominio.yaml, con la página
 *   del marco que lo respalda). Los demás quedan como «sin marco»: visibles, no ocultos.
 * - Lo propio de un sector (p. ej. riesgo clínico en un hospital) va en `riesgos_sector` del dominio,
 *   no aquí: el núcleo solo guarda lo que aplica transversalmente.
 * - `ejemplos` muestra cómo se lee cada riesgo fuera de la banca; no son exigencias.
 */
export const GRUPOS = ["financiero", "operacional", "estrategico", "cumplimiento"] as const;
export type Grupo = (typeof GRUPOS)[number];

export const TAXONOMIA = [
  { id: "credito", grupo: "financiero", nombre: "Crédito y contraparte", descripcion: "Pérdida porque deudores, clientes o contrapartes no pagan o se deterioran.", ejemplos: "Banco/caja: cartera de créditos (PD, LGD, EAD). Hospital: deuda de aseguradoras y pacientes. Startup: cuentas por cobrar." },
  { id: "concentracion", grupo: "financiero", nombre: "Concentración", descripcion: "Dependencia relevante de un deudor, cliente, sector, pagador, proveedor o factor común.", ejemplos: "Caja: afiliados de pocas empresas. Hospital: un asegurador dominante. Startup: un cliente que es la mitad de los ingresos." },
  { id: "mercado", grupo: "financiero", nombre: "Mercado", descripcion: "Pérdida por movimientos de tasas, monedas y precios en posiciones valorizadas a mercado.", ejemplos: "Cartera de inversiones, derivados, deuda en moneda extranjera." },
  { id: "tasa-interes", grupo: "financiero", nombre: "Tasa de interés del balance", descripcion: "Impacto de tasas y reajustes en el margen y el valor económico de activos y pasivos no transados (en banca: RMLB).", ejemplos: "Banco: libro de banca. Caja: crédito social a tasa fija financiado a tasa variable. Empresa: deuda a tasa variable." },
  { id: "liquidez", grupo: "financiero", nombre: "Liquidez y financiamiento", descripcion: "No poder cumplir obligaciones a tiempo, o hacerlo solo con pérdida relevante; incluye acceso a financiamiento.", ejemplos: "Banco: descalce de plazos. Hospital: plazos de pago de aseguradoras. Startup: runway y dependencia de la próxima ronda." },
  { id: "solvencia", grupo: "financiero", nombre: "Solvencia y suficiencia de capital", descripcion: "Que el patrimonio no alcance para absorber pérdidas inesperadas y seguir operando.", ejemplos: "Banco: patrimonio efectivo. Caja: fondo social. Startup: patrimonio negativo tras pérdidas acumuladas." },
  { id: "operacional", grupo: "operacional", nombre: "Operacional", descripcion: "Fallas de procesos, personas o eventos externos, incluido fraude y riesgo legal.", ejemplos: "Errores de proceso, fraude interno, continuidad de negocio." },
  { id: "tecnologico-ciber", grupo: "operacional", nombre: "Tecnológico y ciberseguridad", descripcion: "Fallas o ataques sobre sistemas e información.", ejemplos: "Caída de sistemas, ransomware, deuda técnica crítica." },
  { id: "datos-privacidad", grupo: "operacional", nombre: "Datos y privacidad", descripcion: "Calidad, integridad y protección de datos, en especial personales o sensibles.", ejemplos: "Hospital: fichas clínicas. Software: datos de usuarios. Banco: datos de clientes." },
  { id: "terceros", grupo: "operacional", nombre: "Terceros y externalización", descripcion: "Dependencia de proveedores o servicios externalizados críticos.", ejemplos: "Nube, laboratorios externos, procesadores de pago." },
  { id: "modelo", grupo: "operacional", nombre: "Modelo", descripcion: "Decisiones erradas por modelos mal especificados, mal usados o mal implementados.", ejemplos: "Scoring, provisiones, proyecciones financieras, modelos de IA." },
  { id: "estrategico-negocio", grupo: "estrategico", nombre: "Estratégico y de modelo de negocio", descripcion: "Decisiones estratégicas desalineadas, supuestos de negocio que no se cumplen o incapacidad de adaptarse.", ejemplos: "Startup: product-market fit, tracción. Hospital: cambios en financiamiento público." },
  { id: "reputacional", grupo: "estrategico", nombre: "Reputacional", descripcion: "Pérdida de confianza de clientes, pacientes, afiliados, inversionistas o reguladores.", ejemplos: "Incidente público, reclamos masivos." },
  { id: "climatico-ambiental", grupo: "estrategico", nombre: "Climático y ambiental", descripcion: "Riesgos físicos y de transición asociados al clima y al ambiente.", ejemplos: "Eventos extremos sobre activos; regulación de emisiones." },
  { id: "cumplimiento", grupo: "cumplimiento", nombre: "Cumplimiento normativo y contractual", descripcion: "Sanciones o pérdidas por incumplir normas, regulación, contratos o covenants.", ejemplos: "Normativa del regulador sectorial, covenants de deuda, contratos con clientes." },
] as const satisfies readonly { id: string; grupo: Grupo; nombre: string; descripcion: string; ejemplos: string }[];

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
