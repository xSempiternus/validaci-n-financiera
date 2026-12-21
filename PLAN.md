# PLAN POR FASES (módulo 1 · dominio piloto CMF RAN 21-13)
Aprobado por el usuario el 2026-12-09.
Umbrales marcados (*) son propuestas mías: ajústalos al aprobar.

| Fase | Entrega | Criterios de aceptación (medibles) |
|---|---|---|
| **0 Fundaciones** ✅ | Monorepo TS, CLAUDE.md, agentes/skills, núcleo + dominios, BD, API mínima, norma versionada | Norma en `data/normas/` con sha256 registrado ✅; `vitest` y `tsc` en verde ✅ |
| **1 Ingesta** ✅ PDF (Word/Excel pendientes) | PDF/Word/Excel → páginas, secciones, IDs, cajas | N° de páginas extraídas = N° real (100%); cada marcador conocido del fixture se halla en su página (100%); misma entrada ⇒ mismos IDs (2 corridas idénticas); PDF sin texto ⇒ error explícito. *Detección de tablas movida a fase 9.* |
| **2 Verificador de citas** ✅ | Módulo determinista + tests | 0 falsos aceptados en ≥30 casos adversariales (cifra alterada, página equivocada, paráfrasis, cita truncada); ≥98% aceptados en casos legítimos (guion de fin de línea, ligaduras, comillas) |
| **3 Marco de referencia** ✅ (falta tu muestra) | RAN 21-13 → requisitos | 100% de requisitos con cita textual verificada contra el PDF de la norma; 100% de secciones/párrafos de la norma asignados a ≥1 requisito o marcados «no exigible» con razón; tú revisas una muestra de 20 (*): ≥95% correctos |
| **4 Fixture ficticio** ✅ | PDF de «Banco Austral Demo» con defectos sembrados + `verdad.yaml` | ≥10 defectos sembrados (*): incumplimientos, omisiones, inconsistencia tabla/cifra, supuesto no declarado; cada uno con página y texto exactos |
| **5 Comparador** ✅ | Veredicto por requisito | 100% de requisitos con veredicto; 100% de «Sí/Sí con obs.» con ≥1 evidencia verificada; «No» con búsqueda documentada; recall sobre defectos sembrados ≥80% y precisión ≥80% (*), medido contra `verdad.yaml` |
| **6 Hallazgos + supuestos + QA** 🟡 (QA 5/5, severidad pendiente; faltan supuestos en informe) | Borradores, supuestos, informe QA | 0 hallazgos sin evidencia verificada; severidad solo de tu escala (sin escala ⇒ «pendiente», probado); QA detecta 100% de las 5 citas corruptas inyectadas a propósito |
| **7 Exportes** 🟡 (Excel ✅; Word con plantilla provisional) | Excel (matriz) + Word (plantilla) | Excel con columnas exactas `Sección CMF \| Resumen \| Qué revisar \| Cumple \| Evidencia (página) \| Observaciones`; filas = requisitos (100%); reabrir y contar coincide con la BD; Word usa tu plantilla; bloquea con hallazgos en borrador |
| **8 Frontend** 🟡 (6 vistas, nuevo encargo, exportes, app de escritorio + PWA privada; falta plan de pruebas) | 5 vistas | Clic en requisito/hallazgo abre la página correcta con la cita resaltada (30/30 casos de prueba, Playwright); filtros de matriz coinciden con la API; aprobar hallazgo cambia estado y queda registrado |
| **9 Coherencia interna** | Tabla resumen vs gráficos/tablas del mismo documento | Sobre el fixture: detecta las inconsistencias sembradas con cifras; las no verificables (gráfico sin valores) quedan como supuesto |

Cada fase cierra con: tests en verde, commit, actualización de `CLAUDE.md` (estado) y tu visto bueno.

## Resultados medidos
- Fase 2: 20/20 casos legítimos aceptados; 0/32 adversariales aceptados.
- Fase 1: fixture 4/4 páginas, 100% de líneas en su página, IDs idénticos en 2 corridas, PDF sin texto rechazado; RAN real: 31/31 páginas con texto, 3/3 citas reales verificadas, cifra alterada rechazada, capítulos I–V y anexos 1–3 detectados.

- Fase 3: 168 requisitos (Anexo 1 incluido), 168/168 citas verificadas contra el PDF, 31/31 páginas cubiertas, 6/6 familias con requisitos, 7 inconsistencias de la norma verificadas; el auditor detecta 8/8 tipos de error sembrados. Revisión: `docs/requisitos-cmf-ran-21-13.md`.

- Fase 4: 14 defectos sembrados (9 incumplimientos, 2 omisiones, 2 inconsistencias internas, 1 supuesto no declarado) en 13 requisitos de 5 familias + 2 de coherencia interna; 8 controles para medir falsos positivos; 22/22 citas verificadas en su página y en ninguna otra; PDF reproducible byte a byte (sha256 4fc2789b…). Verificador memoizado: suite de 55 s a 4 s.
- Fase 5: corrida 2026-12-21 con subagentes especialistas sin acceso a la verdad (instrucciones prohibían abrir verdad.yaml, el generador y los tests). 168/168 requisitos con veredicto; 0 rechazados por reglas; 0 citas fallidas; recall 14/14 (100%); precisión 100% (13 VP de requisitos + 2 de coherencia, 0 FP). Antes de corregir una errata de la verdad (control III.6-05 mal puesto: el documento no informa resultados de tensión) la precisión medida fue 93%. Limitación: el mismo agente orquestador escribió la verdad y las instrucciones; el diseño del fixture es conocido por él. La medición independiente exige un documento sembrado por otra persona.

## Pendiente del usuario
0. **Revisar la muestra de 20 requisitos** (fase 3).
1. **Escala de severidad** (`dominios/cmf-ran-21-13/escala_severidad.yaml`) — antes de fase 6.
2. **Plantilla Word** del informe — antes de fase 7.
3. **Plantilla del plan de pruebas** — o aprobar un borrador propuesto.
