# ARQUITECTURA

## 1. Vista general

```mermaid
flowchart LR
  U[Validador] --> FE[Frontend Next.js + Tailwind]
  FE <-->|REST| API[FastAPI]
  API --> DB[(SQLite)]
  API --> FS[(Archivos locales: PDFs, JSON de ingesta, exportes)]
  API --> ORQ[Orquestador · opus]
  ORQ --> ING[Ingesta · sonnet]
  ORQ --> NOR[Normativa · opus]
  ORQ --> BUS[Búsqueda de pasajes · código + sonnet]
  BUS --> CMP[Comparador: 5 especialistas · opus]
  ORQ --> COH[Coherencia interna · código + sonnet]
  COH --> VER
  ORQ --> HAL[Hallazgos · opus]
  ORQ --> QA[QA auditor · opus]
  ORQ --> INF[Informe · sonnet]
  ING -->|páginas, tablas, secciones, IDs estables| DB
  NOR -->|requisitos| DB
  CMP -->|veredictos + evidencias| VER
  HAL -->|hallazgos borrador| VER
  VER{{Verificador determinista de citas · código, sin LLM}} --> DB
  QA -.->|solo lee y reporta| DB
  DB --> GATE{Aprobación humana}
  GATE -->|hallazgos aprobados| INF
  INF --> XLSX[Matriz Excel]
  INF --> DOCX[Informe Word]
```

## 2. Decisiones y por qué

| Decisión | Razón |
|---|---|
| Python en todo el backend (FastAPI + `claude-agent-sdk` Python) | Un solo lenguaje para agentes, ingesta, Excel/Word y la futura réplica cuantitativa. |
| **Verificador de citas = código determinista**, no un agente | Un LLM no debe certificar a otro LLM. El agente QA (opus) audita lo que el código no puede (¿la cita respalda la conclusión?, coherencia), pero la existencia de la cita la decide código. |
| SQLite + archivos | Local, simple, migrable a Postgres. |
| Extracción con `pdfplumber` (texto + cajas de palabras por página) | Permite resaltar la cita en el visor. Licencia MIT (PyMuPDF es AGPL). Word/Excel: `python-docx`/`openpyxl`; para Word sin páginas fijas se convierte a PDF con LibreOffice y se cita esa paginación. |
| Visor: `pdf.js` con capa de resaltado desde cajas guardadas | Clic en hallazgo/requisito → página exacta con cita resaltada. |
| Next.js + Tailwind (se mantiene tu sugerencia) | Sin objeción; tablas densas con TanStack Table. |
| Veredicto no se guarda sin evidencia verificada | Un «Sí» o «Sí, con observaciones» exige ≥1 evidencia verificada. Un «No» exige registrar qué se buscó y dónde (ausencia documentada). |

## 2b. Especialistas y reparto opus / sonnet / código
Vista interactiva (diagrama + monitor simulado): `docs/arquitectura.html`.

| Agente | Modelo | Tarea |
|---|---|---|
| Orquestador | opus | Plan de pruebas, reparto, detiene el flujo antes del informe |
| Normativa | opus | Norma → requisitos con cita literal, cobertura total |
| Especialistas (5) | opus | IAPE y objetivo de capital (PAC) · pruebas de tensión y escenarios · metodología y modelos · calidad de datos · gobernanza, riesgos materiales y documentación |
| Hallazgos | opus | Redacción y severidad con la escala entregada |
| QA auditor | opus | Respaldo de citas y consistencia entre especialistas; solo reporta |
| Ingesta | sonnet + código | Extracción en código; sonnet revisa completitud |
| Búsqueda de pasajes | código + sonnet | Búsqueda léxica + reordenamiento; reduce lo que lee opus; no decide |
| Coherencia interna | código + sonnet | Extrae cifras de tablas/gráficos; compara código; materialidad la juzga el especialista |
| Informe | sonnet + código | Llena Excel y Word con hallazgos aprobados |
| Verificador de citas | código | Exacta / normalizada / fallida |

Analogía: subsistemas débilmente acoplados con la misma condición de borde (esquema de salida, criterio de veredicto, verificador). El acoplamiento entre familias lo revisan orquestador y QA.
Riesgo: más especialistas = más costo y criterios dispares. Se valida con A/B en el fixture (5 especialistas vs. 1 comparador); si no mejoran recall/precisión, se fusionan. Familias provisorias hasta leer el RAN 21-13 oficial.

## 3. Verificación de citas (núcleo del sistema)
Entrada: `(documento_id, página, cita)`. Normalización aplicada a ambos lados: Unicode NFKC, ligaduras, comillas/guiones tipográficos, unión de palabras cortadas por guion de fin de línea, colapso de espacios y saltos. Resultado:
- `exacta`: la cita aparece literal en el texto de esa página.
- `normalizada`: aparece solo tras normalizar.
- `fallida`: no aparece (aunque exista en otra página → se informa «página incorrecta» y se sugiere la real, pero **no** se aprueba sola).
Mínimo de longitud de cita (parámetro) para evitar citas triviales. Cifras y números se comparan sin tolerancia. La similitud semántica nunca aprueba.
Guarda también las cajas (bbox) de la coincidencia para el resaltado.

## 4. Flujo del módulo 1
1. Orquestador crea el encargo y el plan de pruebas desde `templates/plan_pruebas.yaml`.
2. Ingesta del PDF de metodología y de la norma → páginas, tablas, secciones, IDs estables.
3. Normativa convierte la norma en requisitos (verificados contra el texto de la norma; cobertura 100% de secciones o marcadas «no exigible»).
4. Comparador: por requisito, evidencia + veredicto. Verificador deshabilita lo no verificable.
5. Hallazgos + supuestos explícitos → borradores. Severidad solo desde `templates/escala_severidad.yaml` (la entregas tú; sin escala, severidad = «pendiente»).
6. QA auditor revisa y reporta (no edita).
7. **Aprobación humana** de hallazgos en el frontend.
8. Informe: Excel (matriz) y Word (plantilla).

## 5. Modelo de datos (SQLite)
`documento(id, nombre, tipo, version, n_paginas, hash_sha256)` · `pagina(documento_id, n, texto, palabras_bbox_json)` · `seccion(id, documento_id, titulo, pag_ini, pag_fin)` · `tabla/figura(id, documento_id, pagina, …)` ·
`requisito(id, norma_doc_id, seccion, texto, que_revisar, pagina_norma, cita_norma, cita_verificada)` ·
`evidencia(id, documento_id, pagina, cita, verificada, metodo[exacta|normalizada|fallida], bbox_json)` ·
`veredicto(requisito_id, cumple[Sí|Sí, con observaciones|No|No aplica], observacion, busqueda_ausencia)` + `veredicto_evidencia` ·
`hallazgo(id, ambito, prueba_id, descripcion, recomendacion, severidad, estado[borrador|aprobado], aprobado_por, aprobado_en)` + `hallazgo_evidencia` ·
`supuesto(id, etapa, que_falta, supuesto_usado, por_que, alternativa, efecto)` ·
`prueba_plan(id, nombre, aplica, estado, documentada_en)` · `corrida(id, agente, modelo, entrada_hash, salida_json, ts)` (auditoría de cada llamada).
IDs de ingesta estables: `hash(documento)+pagina+orden` → misma entrada, mismos IDs.

## 6. API (FastAPI), resumen
`POST /documentos` · `GET /documentos/{id}/paginas/{n}` · `POST /normas/{id}/requisitos` · `POST /encargos/{id}/comparar` · `GET /encargos/{id}/matriz?cumple=&seccion=` · `GET/PATCH /hallazgos` · `POST /hallazgos/{id}/aprobar` · `GET /encargos/{id}/plan` · `POST /encargos/{id}/exportar/{xlsx|docx}` (bloquea si hay hallazgos en borrador sin decidir).

## 7. Frontend (vistas)
1 Visor lado a lado (pdf.js ×2, resalta cita) · 2 Matriz coloreada con filtros · 3 Hallazgos (editar/aprobar) · 4 Tablero del plan · 5 Exportación · **6 Monitor de corrida**: diagrama con nodos activos, tabla por agente (estado, progreso, citas ok/fallidas), conteo de veredictos y bitácora en vivo vía SSE desde FastAPI (eventos de la tabla `corrida`). Azul marino, tablas densas, sin gráficos decorativos.

## 8. Privacidad: tensión que hay que resolver
«Todo local» choca con usar agentes: el texto del documento viaja al modelo. Propuesta:
- Desarrollo y pruebas: solo documentos ficticios y normativa pública.
- Documentos reales de clientes: **no** se cargan hasta definir un endpoint autorizado (p. ej. Bedrock/Vertex dentro de la cuenta del banco o acuerdo de retención cero, con visto bueno del cliente/compliance). El código queda parametrizado por proveedor.
- Lo que sí es local: base, archivos, verificación, exportes. `data/clientes/` está en `.gitignore`.
- El repo es privado.

## 9. Riesgos
- Descarga de la norma: el entorno actual no alcanza `cmfchile.cl` (proxy lo bloquea); requiere habilitar el host o que subas el PDF.
- PDFs escaneados: sin OCR no hay texto → ingesta lo detecta y falla explícito (OCR queda fuera del MVP).
- Documentos Word: la paginación depende de la conversión; se fija y se registra.
- Coherencia tabla↔gráfico: solo viable si el gráfico tiene valores rotulados o datos subyacentes; si no, se registra como supuesto.
