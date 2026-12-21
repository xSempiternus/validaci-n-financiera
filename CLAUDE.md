# CLAUDE.md — Plataforma agéntica de validación de riesgo y cumplimiento

## Usuario y estilo
Consultor de riesgo (validación independiente de modelos, banca chilena), físico: analogías de sistemas dinámicos cuando ayuden. Español de Chile, breve y directo. Recomienda y cuestiona (también tus propias decisiones); si una petición es mala idea, dilo antes. No borrar trabajo sin confirmar.

## Foco
Experto genérico en revisión de riesgo y cumplimiento aplicable a cualquier proyecto (banca, startups, software, salud, normativo). **Núcleo genérico + paquetes de dominio** (`dominios/<id>/`). Piloto: CMF RAN 21-13 completo (contexto: riesgo financiero). «Riesgo financiero» = taxonomía del núcleo (`packages/core/src/taxonomia.ts`, 12 riesgos); cada dominio declara cuáles cubre su marco y los demás quedan como «sin marco».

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
apps/api/            Fastify (rutas por fase)          apps/web/  Next.js + Tailwind (fase 8)
packages/core/       esquemas zod, cargador de dominios, taxonomía de riesgos
packages/db/         SQLite + Drizzle (esquema, migraciones)
packages/verificador/ verificación de citas (determinista)
packages/ingesta/    pdf.js → páginas, fragmentos con cajas, secciones; fixtures ficticios
packages/marco/      requisitos del marco: carga, auditoría por código, informe de revisión
dominios/<id>/       dominio.yaml, especialistas/, escala, plantillas   (_plantilla para crear nuevos)
data/normas/         marcos públicos versionados (sha256)    data/clientes/ (ignorado)
data/fixtures/       ingesta/ (PDF de prueba) · iape-austral/ (IAPE ficticio + verdad.yaml)
workers/             Python aislado para réplica cuantitativa (fase posterior)
docs/arquitectura.html  diagrama + monitor simulado
```

## Comandos
`pnpm test` (vitest) · `pnpm typecheck` · `pnpm fixture` (regenera fixtures de ingesta) · `pnpm marco dominios/<id>` (audita requisitos y genera docs/requisitos-<id>.md) · `npx drizzle-kit generate` (migraciones) · `pnpm --filter @vf/api dev`.

## Convenciones
TypeScript estricto, ESM, Node 22, pnpm. Tests junto a cada paquete (`test/`). Commits por etapa, en español. Cada llamada a agente se registra en `corrida`.

## Estado del proyecto
- [x] Diseño aprobado (2026-12-09): núcleo + dominios, stack TS.
- [x] Repo: github.com/xSempiternus/validaci-n-financiera (renombrar a `validacion-financiera` pendiente, lo hace el usuario).
- [x] Fase 0: monorepo, esquemas, dominios, BD, API mínima, RAN 21-13 versionado (sha256 bfaf6fc6…; circulares 2.270/2020 y 2.365/2025; vigencia por confirmar).
- [x] Fase 1 (PDF): ingesta con IDs estables, cajas y secciones. Word/Excel pendientes. Tablas → fase 9.
- [x] Fase 2: verificador (20/20 legítimos, 0/32 adversariales aceptados).
- [x] Fase 3: 168 requisitos del RAN 21-13 en 6 familias (incluye Anexo 1 RMLB por decisión del usuario, 2026-12-10), 168/168 citas verificadas, 31/31 páginas, 7 inconsistencias de la norma documentadas. Pendiente: revisión de la muestra de 20 por el usuario.
- [x] Fase 4: IAPE ficticio de «Banco Austral Demo» (6 págs.) con 14 defectos sembrados (4 tipos) y 8 controles; verdad en `data/fixtures/iape-austral/verdad.yaml` (escrita a mano, 100% de citas verificadas por código en su página y solo en ella).
- [ ] Fase 5: comparador — siguiente (requiere API key para el runner; la medición contra la verdad es código).
- Nota: sin API key en el entorno, la fase 3 la ejecutó Claude Code como agente marco-referencia; el runner del Agent SDK queda para cuando haya key.
- [ ] Fases 5–9.
Pendiente del usuario: escala de severidad, plantilla Word, plantilla del plan de pruebas.
