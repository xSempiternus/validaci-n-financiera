# Corrida 2026-12-21-iape-austral

Documento: data/fixtures/iape-austral/iape-banco-austral-demo.pdf (6 págs., ficticio). Dominio: cmf-ran-21-13.

| Métrica | Valor | Criterio |
|---|---|---|
| Requisitos con veredicto | 168/168 | 100% |
| Veredictos rechazados por reglas | 0 | 0 |
| Citas que no verifican | 0 | 0 |
| Recall sobre defectos sembrados | 100% (14/14) | ≥80% |
| Precisión | 100% | ≥80% |
| Exactitud en requisitos evaluados | 100% | — |

Veredictos: No 134 · Sí, con observaciones 20 · Sí 7 · No aplica 7

## Defectos sembrados
| Defecto | Tipo | Requisitos | Esperado | Obtenido | Detectado |
|---|---|---|---|---|---|
| D01 | incumplimiento | II.5.2-03 | No | No | sí |
| D02 | incumplimiento | III-01 | No | No | sí |
| D03 | incumplimiento | II.2-05, III.3-02 | No | No / No | sí |
| D04 | omision | II.2-06 | No o Sí, con observaciones | Sí, con observaciones | sí |
| D05 | incumplimiento | A1-15 | No | No | sí |
| D06 | incumplimiento | A1-17 | No | No | sí |
| D07 | incumplimiento | A1-26 | No | No | sí |
| D08 | inconsistencia | coherencia | incoherencia | incoherencia C02 | sí |
| D09 | inconsistencia | coherencia | incoherencia | incoherencia C01 | sí |
| D10 | supuesto_no_declarado | II.5.3-17 | No o Sí, con observaciones | No | sí |
| D11 | incumplimiento | II.5.3-15 | No | No | sí |
| D12 | incumplimiento | II.3-02 | No | No | sí |
| D13 | omision | II.5.3-14 | No | No | sí |
| D14 | incumplimiento | A1-04 | No | No | sí |

## Controles (el documento cumple)
| Requisito | Esperado | Obtenido | Correcto |
|---|---|---|---|
| III-02 | Sí | Sí | sí |
| II.1-01 | Sí | Sí | sí |
| II.3-03 | Sí | Sí | sí |
| II.6-01 | Sí o Sí, con observaciones | Sí | sí |
| A1-05 | Sí o Sí, con observaciones | Sí, con observaciones | sí |
| A1-12 | Sí | Sí | sí |
| A1-28 | Sí | Sí | sí |

## Falsos positivos
Ninguno.

## Problemas de consolidación
- Faltantes: ninguno
- Rechazados: ninguno
- Citas fallidas: ninguna
- Fuera de la verdad (no medidos): 148 requisitos (No 122, Sí, con observaciones 18, No aplica 7, Sí 1)
