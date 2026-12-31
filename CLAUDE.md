# CLAUDE.md — Plataforma agéntica de validación de riesgo y cumplimiento

## Usuario y estilo
Consultor de riesgo (validación independiente de modelos, banca chilena), físico: analogías de sistemas dinámicos cuando ayuden. Español de Chile, breve y directo. Recomienda y cuestiona (también tus propias decisiones); si una petición es mala idea, dilo antes. No borrar trabajo sin confirmar.

## Foco
Experto genérico en revisión de riesgo y cumplimiento para **cualquier organización** (bancos, cajas de compensación, hospitales, software, startups y proyectos), no solo banca. **Núcleo genérico + paquetes de dominio** (`dominios/<id>/`). Piloto: CMF RAN 21-13 completo (contexto: riesgo financiero). Taxonomía transversal del núcleo (`packages/core/src/taxonomia.ts`, 15 riesgos en 4 grupos: financiero, operacional, estratégico, cumplimiento); cada dominio declara su `sector`, los riesgos que cubre su marco (los demás quedan «sin marco») y sus `riesgos_sector` propios. Guía: `dominios/README.md`.

## Reglas no negociables
1. **Trazabilidad**: toda afirmación cita fuente (documento, página, sección, ecuación o celda). Sin cita no hay hallazgo.
2. **Citas verificadas por código** (`packages/verificador`: exacta o normalizada en esa página). Falla ⇒ se rechaza o se marca. Similitud semántica nunca aprueba.
3. **Coherencia interna**: el documento debe reproducir sus tablas/gráficos con sus cifras.
4. **Supuestos explícitos**: qué falta, qué se usó, por qué, alternativa, efecto medido.
5. Solo observaciones que muevan resultados o cumplimiento. Nada de gramática.
6. Veredictos: «Sí», «Sí, con observaciones», «No», «No aplica». Nunca «Parcial».
7. **Severidad solo con la escala del dominio** (`dominios/<id>/dominio.yaml` → `escala_severidad`). Sin escala ⇒ «pendiente». No inventar escalas, normas, artículos ni cifras.
8. **Humano en el loop**: nada va al informe sin hallazgos aprobados.
9. **Privacidad**: sin datos reales de clientes en desarrollo; solo fixtures ficticios y normativa pública. `data/clientes/` ignorado por git.
10. **QA real**: probar con casos conocidos antes de decir que funciona; informar fallos tal cual.

## Modelos
El más barato que resuelva sin perder rigor. Opus: orquestador, marco de referencia, especialistas, hallazgos, QA, réplica. Sonnet: ingesta (revisión), búsqueda de pasajes, coherencia (extracción), informe. Código: extracción PDF, verificador de citas, comparación numérica, exportes.

## Agentes y skills
`.claude/agents/`: orquestador · ingesta · marco-referencia · busqueda-pasajes · especialista (genérico; carga `dominios/<id>/especialistas/<familia>.md`) · coherencia · hallazgos · qa-auditor · informe · replica-cuantitativa (fase posterior).
`.claude/skills/`: validacion-documentos · marco-referencia · redaccion-hallazgos · qa-citas.

## Estructura
```
apps/api/            Fastify: /api/* (encargos, corridas, ejecutar agentes, PDFs, resaltado, revisiones, exportes, acceso con token) y sirve apps/web/dist
apps/desktop/        Electron: motor + interfaz en la app; ajustes (clave cifrada, acceso remoto = PWA privada); instaladores
apps/web/            Vite + React, estética ADA Work, tutorial de onboarding, PWA, pdf.js en el navegador
packages/core/       esquemas zod, cargador de dominios, taxonomía de riesgos
packages/db/         SQLite + Drizzle (esquema, migraciones)
packages/verificador/ verificación de citas (determinista)
packages/ingesta/    pdf.js → páginas, fragmentos con cajas, secciones; fixtures ficticios
packages/marco/      requisitos del marco: carga, auditoría por código, informe de revisión
packages/comparador/ consolida salidas de agentes, verifica citas, mide recall/precisión contra verdad.yaml
packages/agentes/    ejecutor: especialistas por familia (lotes) → verificación → 1 ronda de corrección → coherencia; llamador Claude API o réplica
packages/exportes/   Excel (matriz + hallazgos + trazabilidad) y Word (plantilla provisional; bloquea con borradores)
dominios/<id>/       dominio.yaml, especialistas/, escala, plantillas   (_plantilla para crear nuevos)
data/normas/         marcos públicos versionados (sha256)    data/clientes/ (ignorado)
data/fixtures/       ingesta/ (PDF de prueba) · iape-austral/ (IAPE ficticio + verdad.yaml)
data/corridas/<id>/  corrida.json, informe.md, agentes/ (salidas crudas e instrucciones)
workers/             Python aislado para réplica cuantitativa (fase posterior)
docs/arquitectura.html  diagrama + monitor simulado
```

## Comandos
`pnpm app` (plataforma en :4000) · `pnpm escritorio` (Electron dev) · `pnpm instalador` (instalador del SO actual) · `pnpm servidor` (0.0.0.0, exige VALIDA_TOKEN) · `pnpm test` (vitest) · `pnpm typecheck` · `pnpm fixture` (regenera fixtures de ingesta) · `pnpm marco dominios/<id>` (audita requisitos y genera docs/requisitos-<id>.md) · `pnpm cita <pdf> <pág> "<cita>"` (verifica una cita; lo usan los agentes) · `pnpm corrida <dir-salidas> <id>` (consolida salidas de agentes, verifica y mide contra la verdad) · `pnpm demo-v2` (reconstruye la corrida de demostración del IAPE v2 corregido) · `npx drizzle-kit generate` (migraciones) · `pnpm --filter @vf/api dev`.

## Convenciones
TypeScript estricto, ESM, Node 22, pnpm. Tests junto a cada paquete (`test/`). Commits por etapa, en español. Cada llamada a agente se registra en `corrida`.
**Commit y push siempre** (pedido del usuario, 2026-12-22): cada cambio terminado, aunque sea ligero, se commitea y se sube/mergea a main en el momento, con tests en verde si toca código. Al cerrar una sesión, revisar `git status` y recordarle al usuario lo que quede sin subir. Autor: la cuenta del usuario (`xSempiternus`, correo noreply de GitHub), Claude como coautor. Solo cambios reales: sin commits vacíos ni fechas falsas.

## Estado del proyecto
- [x] Diseño aprobado (2026-12-09): núcleo + dominios, stack TS.
- [x] Repo: github.com/xSempiternus/validaci-n-financiera (renombrar a `validacion-financiera` pendiente, lo hace el usuario).
- [x] Fase 0: monorepo, esquemas, dominios, BD, API mínima, RAN 21-13 versionado (sha256 bfaf6fc6…; circulares 2.270/2020 y 2.365/2025; vigencia por confirmar).
- [x] Fase 1 (PDF): ingesta con IDs estables, cajas y secciones. Word/Excel pendientes. Tablas → fase 9.
- [x] Fase 2: verificador (20/20 legítimos, 0/32 adversariales aceptados).
- [x] Fase 3: 168 requisitos del RAN 21-13 en 6 familias (incluye Anexo 1 RMLB por decisión del usuario, 2026-12-10), 168/168 citas verificadas, 31/31 páginas, 7 inconsistencias de la norma documentadas. Pendiente: revisión de la muestra de 20 por el usuario.
- [x] Fase 4: IAPE ficticio de «Banco Austral Demo» (6 págs.) con 14 defectos sembrados (4 tipos) y 8 controles; verdad en `data/fixtures/iape-austral/verdad.yaml` (escrita a mano, 100% de citas verificadas por código en su página y solo en ella).
- [x] Fase 5: comparador (`packages/comparador`) + corrida con 4 subagentes especialistas (opus) y 1 de coherencia (sonnet), sin acceso a la verdad: 168/168 veredictos, 0 rechazados, 0 citas fallidas, recall 14/14, precisión 100% (93% antes de corregir una errata de la verdad, documentada). Corrida en `data/corridas/2026-12-21-iape-austral/` con salidas crudas de los agentes.
- [x] Generalización: taxonomía de 15 riesgos para cualquier organización, `sector` y `riesgos_sector` por dominio, guía `dominios/README.md`.
- [x] Fase 8 parcial (adelantada): frontend con estética ADA Work (antes NOVA), tutorial de onboarding (8 pasos, reabrible), manifiesto PWA, 7 vistas (resumen, matriz, visor con cita resaltada, hallazgos con aprobación persistida, seguimiento, agentes, dominios), escritorio y móvil; toda evidencia de la corrida resalta ≥1 caja (test). Falta: plan de pruebas, monitor en vivo. Uso y distribución: `docs/GUIA-USO.md`.
- [x] Fase 6 (parcial): borradores solo con evidencia verificada (`core/hallazgos.ts`, compartido API/web/exportes); severidad «pendiente» sin escala; QA detecta 5/5 citas corruptas inyectadas. Falta: supuestos en el informe y QA-auditor como agente.
- [x] Fase 7 (parcial): Excel con las 6 columnas exactas (168/168 filas, reabierto y contado en test) + hojas de hallazgos y trazabilidad; Word con plantilla provisional, bloquea con borradores pendientes o sin aprobados. Falta: plantilla Word del usuario.
- [x] Ejecutor de agentes (`packages/agentes`, Messages API con salidas estructuradas, documento en caché): réplica de la fase 5 da recall/precisión 100%. Sin prueba real contra la API (no hay clave en el entorno).
- [x] Nuevo encargo desde la UI (PDF → corrida pendiente → ejecutar → progreso).
- [x] «Importar revisión» (2026-12-24): sin clave de API, el encargo pendiente baja un paquete .zip (documento, requisitos por familia, guías, INSTRUCCIONES.md) para revisarlo en Claude Code; se suben los salida-*.json, se verifican las citas por código y se consolida (rechaza si faltan requisitos). Rutas `/api/corridas/:id/paquete` e `/importar`; probado con las salidas de la fase 5 y en la UI (Electron).
- [x] App de escritorio (Electron 45): AppImage probado empaquetado (demo copiada al primer inicio, visor resalta, acceso remoto con token 401/200, PWA remota entra con token). Release automático: al cambiar la versión de apps/desktop/package.json en main, la Action prueba, construye dmg (arm64)/exe/AppImage y publica el release público (v0.1.0 publicado 2026-12-21; instaladores Mac/Win no probados a mano). Sin firma de código.
- [x] Seguimiento entre revisiones (2026-12-29, issue #1): `core/seguimiento.ts` compara dos corridas del mismo marco por requisito (resuelta, mejoró, sigue abierta, empeoró, nueva, sin observación, sin comparación), sigue los hallazgos aprobados de la anterior y las incoherencias por tipo y citas. Ruta `/api/corridas/:id/seguimiento[?contra=]` (sola solo compara contra una anterior), vista «Seguimiento», hojas en el Excel con `?contra=`. Demo: IAPE ficticio v2 corregido (`CAMBIOS_V2`, `pnpm demo-v2`, corrida `2026-12-29-iape-austral-v2` construida, no de agentes) y verdad esperada en `data/fixtures/iape-austral/seguimiento-v2.yaml`.
- [x] Mapa de la norma (2026-12-31, issue #3): `core/cobertura.ts` (`mapaNorma`) agrupa los veredictos por la `cobertura` de requisitos.yaml (partes I a V y anexos, con páginas); sin veredicto cuenta aparte y una sección fuera de la cobertura queda en `sinSeccion`. Ruta `/api/corridas/:id/mapa`, vista «Mapa» (sección → requisitos → visor, o matriz filtrada con `#/matriz?sec=`), hoja «Mapa de la norma» en el Excel, paso 3 del tutorial (ahora 9 pasos).
- [ ] Fase 9 (coherencia con tablas/gráficos por código).
- [ ] Pulir la interfaz (pedido del usuario, 2026-12-21): simplicidad, qué se muestra y cuándo, más intuitiva.
- Windows: instalado y funcionando según el usuario (2026-12-21).
Pendiente del usuario: escala de severidad, plantilla Word, plantilla del plan de pruebas.
