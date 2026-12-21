# ARQUITECTURA

Vista interactiva (diagrama + monitor de corrida simulado): `docs/arquitectura.html`.

## 1. Idea central: núcleo genérico + paquetes de dominio
El «experto» no vive en el modelo: lo aporta el **marco de referencia** del dominio.
- **Núcleo** (no cambia entre proyectos): ingesta, documento vs marco, documento vs documento, verificación de citas por código, hallazgos, supuestos, aprobación humana y entregables.
- **Paquete de dominio** (`dominios/<id>/`): marco de referencia (norma, estándar, política o criterios), especialistas, escala de severidad, plantilla del plan y del informe.
Analogía: el núcleo son las ecuaciones de movimiento; cada dominio aporta condiciones de borde y parámetros. Cambiar de dominio no reescribe la dinámica.
Piloto: `dominios/cmf-ran-21-13` (riesgo financiero).

**Taxonomía de riesgos** (`packages/core/src/taxonomia.ts`): crédito, concentración, mercado, tasa en libro de banca, liquidez (financieros); operacional, tecnológico/ciber, modelo, estratégico/negocio, reputacional, cumplimiento, climático (no financieros con impacto en capital). Cada dominio declara qué riesgos cubre su marco, con la página que lo respalda; el resto aparece como «sin marco» (el RAN 21-13 no cubre liquidez ni riesgo de modelo). Candidato siguiente: validación de software (formato Fidelya).

## 2. Vista general

```mermaid
flowchart LR
  U[Validador] --> FE[apps/web · Vite + React · estética ADA Work]
  FE <-->|REST + SSE| API[apps/api · Fastify]
  API --> DB[(SQLite · Drizzle)]
  API --> ORQ[Orquestador · opus]
  DOM[[dominios/id: marco, especialistas, escala, plantillas]] --> ORQ
  ORQ --> ING[Ingesta · pdf.js + sonnet]
  ORQ --> MAR[Marco de referencia · opus]
  ORQ --> BUS[Búsqueda de pasajes · código + sonnet]
  BUS --> ESP[Especialistas del dominio · opus]
  ORQ --> COH[Coherencia interna · código + sonnet]
  ESP --> VER{{Verificador de citas · código}}
  COH --> VER
  MAR --> VER
  VER --> HAL[Hallazgos · opus]
  QA[QA auditor · opus] -.->|solo lee| DB
  HAL --> GATE{Aprobación humana}
  GATE --> INF[Informe · sonnet + código]
  INF --> X[Excel] & W[Word]
```

## 3. Stack (TypeScript de punta a punta)
| Capa | Elección | Por qué |
|---|---|---|
| Monorepo | pnpm: `apps/api`, `apps/web`, `packages/{core,db,verificador,ingesta}` | Tipos compartidos; el usuario trabaja en TS |
| Esquemas | zod (`packages/core`) | Salida de agentes validada: un «Sí» sin evidencia verificada no entra |
| Agentes | Claude API (Messages, salidas estructuradas) desde `packages/agentes`; flujo controlado por código | Más simple y auditable que un agente autónomo: el código decide lotes, verificación y consolidación; el modelo solo emite veredictos con cita |
| PDF | pdf.js (`pdfjs-dist`) para extraer y para el visor | El texto que verifica el código y las coordenadas que resalta el visor salen de la misma librería |
| API | Fastify + SSE | Corridas largas y monitor en vivo |
| Base | SQLite + Drizzle (`@libsql/client`) | Datos relacionales, archivo local, privado |
| Exportes | exceljs + docxtemplater | Matriz Excel y Word con plantilla |
| Frontend | Vite + React + CSS propio con tokens de ADA Work; pdf.js en el navegador | Cambio respecto al plan (Next.js + Tailwind): el estilo es un sistema de variables CSS y la app es una SPA servida por la misma API; menos piezas, sin SSR que no se necesita |
| Tests | vitest; Playwright para capturas y revisión visual | |
| Cuantitativo (fase posterior) | worker Python aislado (`workers/`) | pandas/statsmodels para PD, LGD, EAD, stress test |

## 4. Reparto de modelos
| Agente | Modelo | Tarea |
|---|---|---|
| Orquestador | opus | Plan de pruebas, reparto, detiene el flujo antes del informe |
| Marco de referencia | opus | Marco → requisitos atómicos con cita literal, cobertura total, asignación a familias |
| Especialista (uno por familia del dominio) | opus | Veredicto, evidencia, observación, supuestos |
| Hallazgos | opus | Redacción y severidad con la escala del dominio |
| QA auditor | opus | Respaldo de citas, consistencia entre especialistas; solo reporta |
| Ingesta | pdf.js + sonnet | Extracción en código; sonnet revisa completitud |
| Búsqueda de pasajes | código + sonnet | Reduce lo que lee opus; no decide |
| Coherencia interna | código + sonnet | Extrae cifras; compara código; materialidad la juzga el especialista |
| Informe | sonnet + código | Llena Excel y Word con hallazgos aprobados |
| Verificador de citas | código | Exacta / normalizada / fallida |
Riesgo: varios especialistas = más costo y criterios dispares. Se mide con A/B en el fixture (especialistas vs un comparador); si no mejoran recall/precisión, se fusionan.

## 5. Verificación de citas (`packages/verificador`)
Entrada `(página, cita)` contra el texto extraído. Normalización igual en ambos lados: NFKC por carácter (ligaduras), comillas y guiones tipográficos, guion blando, espacios (NBSP, tab, salto) colapsados, marcas combinantes compuestas, guion de fin de línea en dos variantes (unir / conservar). Mayúsculas y cifras sin cambios. Los extremos de la cita no pueden cortar palabras ni cifras («10%» no calza dentro de «110%»). Largo mínimo 15 caracteres. Resultado `exacta | normalizada | fallida` con motivo (`no_encontrada`, `pagina_incorrecta`, `cita_muy_corta`, `pagina_inexistente`), páginas donde sí aparece (informativo, nunca aprueba) y rango en el texto original → cajas para el resaltado.

## 5b. Marco de referencia (`packages/marco`)
`dominios/<id>/requisitos.yaml` contiene cobertura por sección (con páginas y razón si es «no exigible»), supuestos, observaciones sobre la propia norma y requisitos (ID, sección, familia, página, cita literal, resumen, qué revisar). `auditarMarco` verifica por código: citas, observaciones, IDs únicos, familias del dominio, rango de páginas por sección y cobertura de todas las páginas. `pnpm marco` genera la vista de revisión humana con muestra estratificada.

## 6. Modelo de datos (`packages/db/src/esquema.ts`)
documento (rol marco/revisado, sha256) · pagina (texto + fragmentos con cajas) · encargo (dominio, marco, documento) · requisito (familia, evidencia en el marco) · evidencia (verificada, método, motivo, cajas) · veredicto (+ veredicto_evidencia) · hallazgo (+ hallazgo_evidencia, aprobado_por/en) · supuesto · prueba_plan · corrida (agente, modelo, hash de entrada, salida).
IDs de ingesta estables: derivados del sha256 del archivo + página + orden.

## 7. Frontend (fase 8, adelantada)
Estética de ADA Work: cielo degradado, barra lateral de vidrio, tarjetas cuyo borde brilla según su estado, botones píldora, fuentes del sistema; tablas tipo MyWork. **Color por función**: cian = evidencia verificada, violeta = agentes y norma, verde = «Sí», amarillo = «Sí, con observaciones», rojo = «No», gris = «No aplica». Tutorial de onboarding al primer ingreso (botón «Cómo se usa» lo reabre). En celular la barra lateral pasa abajo y la matriz se vuelve tarjetas.
Hecho (2026-12-21): Resumen, Matriz (filtros por veredicto, familia y texto), Visor (documento y norma, cita resaltada con las cajas del backend, solo si verifica), Hallazgos (borradores con evidencia verificada, aprobar/rechazar persistido en `revisiones.json`), Agentes y corrida (métricas contra la verdad), Dominios y riesgos. Pendiente: exportes, plan de pruebas, monitor en vivo (SSE).
Plan original:
1 Visor lado a lado (pdf.js ×2, resalta la cita) · 2 Matriz coloreada con filtros · 3 Hallazgos (editar/aprobar) · 4 Tablero del plan · 5 Exportación · 6 Monitor de corrida (diagrama con nodos activos, tabla por agente, veredictos, bitácora vía SSE).

## 8. Privacidad
El texto de los documentos viaja al modelo cuando trabajan los agentes. Desarrollo: solo documentos ficticios y normativa pública. Documentos reales de clientes: no se cargan hasta definir un endpoint autorizado (p. ej. Bedrock/Vertex en la cuenta del cliente o acuerdo de retención cero) con visto bueno de compliance. Local: base, archivos, verificación, exportes. `data/clientes/` ignorado por git; repo privado.

## 9. Riesgos y limitaciones conocidas
- PDFs escaneados: sin OCR en el MVP → `ErrorSinTexto` explícito.
- Índice de secciones por heurística: en el RAN 21-13 detecta capítulos I–V, numerales y anexos, pero títulos de 2 líneas quedan truncados y algunos ítems numerados de listas entran como secciones. El agente de marco de referencia valida la estructura.
- Detección de tablas: pendiente (pdf.js no entrega tablas); se aborda en la fase de coherencia interna.
- Word: se citará la paginación de su conversión a PDF (LibreOffice), registrada.
- El RAN 21-13 entregado tiene 7 inconsistencias internas documentadas (OM-01 a OM-07 en requisitos.yaml).
- Vigencia del RAN 21-13 entregado: no verificada contra el sitio de la CMF (sin acceso desde el entorno).

## 8. Distribución (2026-12-21)
Una sola base: el motor (Fastify + ejecutor de agentes + verificador) y la interfaz web.
- **Escritorio** (`apps/desktop`, Electron): el motor corre dentro de la app en 127.0.0.1; datos del usuario en su carpeta de aplicación; clave de API cifrada con el llavero del sistema.
- **PWA privada**: la misma app activa «Acceso remoto» (0.0.0.0 + token obligatorio, cookie HttpOnly, límite de intentos). Se usa a través de una red privada (Tailscale/WireGuard); nunca expuesta a internet abierto.
- **Instaladores**: GitHub Action `escritorio` (dmg, exe, AppImage) al etiquetar `v*`. Sin firma de código por ahora.
