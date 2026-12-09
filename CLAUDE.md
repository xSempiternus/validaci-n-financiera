# CLAUDE.md — Plataforma agéntica de validación y cumplimiento CMF

## Usuario y estilo
Consultor de riesgo (validación independiente de modelos, banca chilena), físico: analogías de sistemas dinámicos cuando ayuden. Español de Chile, breve y directo. Recomienda y cuestiona (también tus propias decisiones); si una petición es mala idea, dilo antes. No borrar trabajo sin confirmar.

## Reglas no negociables
1. **Trazabilidad**: toda afirmación cita fuente (documento, página, sección, ecuación o celda). Sin cita no hay hallazgo.
2. **Citas verificadas por código** (coincidencia exacta o normalizada en esa página). Falla ⇒ se rechaza o se marca. Similitud semántica nunca aprueba.
3. **Coherencia interna**: el documento debe reproducir sus tablas/gráficos con sus cifras.
4. **Supuestos explícitos**: qué falta, qué se usó, por qué, alternativa, efecto medido.
5. Solo observaciones que muevan resultados o cumplimiento. Nada de gramática.
6. Veredictos: «Sí», «Sí, con observaciones», «No», «No aplica». Nunca «Parcial».
7. **Severidad solo con la escala entregada** (`templates/escala_severidad.yaml`). Sin escala ⇒ «pendiente». No inventar escalas, normas, artículos ni cifras.
8. **Humano en el loop**: nada va al informe sin hallazgos aprobados.
9. **Privacidad**: sin datos reales de clientes en desarrollo; solo fixtures ficticios y normativa pública. `data/clientes/` ignorado por git.
10. **QA real**: probar con casos conocidos antes de decir que funciona; informar fallos tal cual.

## Modelos
El más barato que resuelva sin perder rigor. Opus: juicio experto o conclusión que va al informe (orquestador, normativa, 5 especialistas, hallazgos, QA, réplica). Sonnet: ingesta, búsqueda de pasajes, coherencia (extracción) e informe. Código: verificador de citas, comparación numérica, exportes.

## Agentes (`.claude/agents/`) y skills (`.claude/skills/`)
orquestador · ingesta · normativa · busqueda-pasajes · esp-iape-pac · esp-tension · esp-metodologia · esp-datos · esp-gobernanza · coherencia · hallazgos · qa-auditor · informe · replica-cuantitativa (fase posterior).
Skills: validacion-documentos, normativa-cmf, redaccion-hallazgos, qa-citas.

## Estructura
```
backend/app/{api,agents,core,db,ingest,qa,export}   FastAPI + Agent SDK (Python)
backend/tests/                                       pytest
frontend/                                            Next.js + Tailwind (fase 8)
data/normas/  data/fixtures/  data/clientes/(ignorado)
templates/                                           plan_pruebas, escala_severidad, plantilla Word
docs/
```

## Convenciones
Python 3.13, pytest. Commits por etapa, mensaje en español. Cada llamada a agente se registra en `corrida`.

## Estado del proyecto
- [x] Fase de diseño: ARQUITECTURA.md, PLAN.md, agentes, skills, estructura (**pendiente de tu aprobación**).
- [x] Repo remoto: github.com/xSempiternus/validaci-n-financiera (renombrar pendiente).
- [ ] Fase 0 Fundaciones — bloqueada: cmfchile.cl no accesible desde el entorno (o subir PDF).
- [ ] Fases 1–9 — no iniciadas.
