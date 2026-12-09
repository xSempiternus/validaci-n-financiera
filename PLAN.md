# PLAN POR FASES (módulo 1)
Umbrales marcados (*) son propuestas mías: ajústalos al aprobar.

| Fase | Entrega | Criterios de aceptación (medibles) |
|---|---|---|
| **0 Fundaciones** | Repo, CLAUDE.md, agentes/skills, esqueleto backend, norma RAN 21-13 descargada y versionada | Norma en `data/normas/` con hash y fecha de descarga registrados; `pytest` corre en verde; acceso a cmfchile.cl resuelto o PDF subido por ti |
| **1 Ingesta** | PDF/Word/Excel → páginas, tablas, secciones, IDs | N° de páginas extraídas = N° real (100%); cada marcador conocido del fixture se halla en su página (100%); misma entrada ⇒ mismos IDs (2 corridas idénticas); tablas del fixture detectadas (N de N); PDF sin texto ⇒ error explícito |
| **2 Verificador de citas** | Módulo determinista + tests | 0 falsos aceptados en ≥30 casos adversariales (cifra alterada, página equivocada, paráfrasis, cita truncada); ≥98% aceptados en casos legítimos (guion de fin de línea, ligaduras, comillas) |
| **3 Normativa** | RAN 21-13 → requisitos | 100% de requisitos con cita textual verificada contra el PDF de la norma; 100% de secciones/párrafos de la norma asignados a ≥1 requisito o marcados «no exigible» con razón; tú revisas una muestra de 20 (*): ≥95% correctos |
| **4 Fixture ficticio** | PDF de «Banco Austral Demo» con defectos sembrados + `verdad.yaml` | ≥10 defectos sembrados (*): incumplimientos, omisiones, inconsistencia tabla/cifra, supuesto no declarado; cada uno con página y texto exactos |
| **5 Comparador** | Veredicto por requisito | 100% de requisitos con veredicto; 100% de «Sí/Sí con obs.» con ≥1 evidencia verificada; «No» con búsqueda documentada; recall sobre defectos sembrados ≥80% y precisión ≥80% (*), medido contra `verdad.yaml` |
| **6 Hallazgos + supuestos + QA** | Borradores, supuestos, informe QA | 0 hallazgos sin evidencia verificada; severidad solo de tu escala (sin escala ⇒ «pendiente», probado); QA detecta 100% de las 5 citas corruptas inyectadas a propósito |
| **7 Exportes** | Excel (matriz) + Word (plantilla) | Excel con columnas exactas `Sección CMF \| Resumen \| Qué revisar \| Cumple \| Evidencia (página) \| Observaciones`; filas = requisitos (100%); reabrir y contar coincide con la BD; Word usa tu plantilla; bloquea con hallazgos en borrador |
| **8 Frontend** | 5 vistas | Clic en requisito/hallazgo abre la página correcta con la cita resaltada (30/30 casos de prueba, Playwright); filtros de matriz coinciden con la API; aprobar hallazgo cambia estado y queda registrado |
| **9 Coherencia interna** | Tabla resumen vs gráficos/tablas del mismo documento | Sobre el fixture: detecta las inconsistencias sembradas con cifras; las no verificables (gráfico sin valores) quedan como supuesto |

Cada fase cierra con: tests en verde, commit, actualización de `CLAUDE.md` (estado) y tu visto bueno.

## Lo que necesito de ti
1. Aprobar o ajustar este plan y ARQUITECTURA.md (en especial §8 privacidad).
2. **Escala de severidad** oficial (`templates/escala_severidad.yaml`).
3. **Plantilla Word** del informe y **plantilla del plan de pruebas**.
4. Habilitar acceso a `www.cmfchile.cl` en el entorno, o subir el PDF del RAN 21-13.
5. Crear el repo en GitHub (ver nota abajo).
