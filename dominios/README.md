# Dominios: un marco de referencia por carpeta

La plataforma es la misma para cualquier organización; lo que cambia es **contra qué** se revisa.
Un dominio empaqueta ese marco (norma, estándar, política interna o criterios de un inversionista),
los riesgos que cubre y los especialistas que lo revisan.

| Organización | Qué documento se revisa | Marco típico (lo entrega el usuario) | Riesgos propios del sector (ejemplos) |
|---|---|---|---|
| Banco | IAPE, metodologías de provisiones, stress test | Norma del regulador bancario (piloto: `cmf-ran-21-13`) | — |
| Caja de compensación | Gestión de riesgo de crédito social, liquidez, solvencia | Normativa del regulador de seguridad social aplicable + políticas internas | `prestaciones` (obligaciones con afiliados) |
| Hospital / clínica | Plan financiero, gestión de riesgos, continuidad | Normativa sanitaria y de acreditación + políticas internas | `clinico` (seguridad del paciente) |
| Software | Arquitectura, continuidad, seguridad, privacidad | Estándar o política de seguridad y privacidad adoptada | `producto` (fallas del producto en producción) |
| Startup / proyecto | Plan de negocio, modelo financiero, data room | Criterios de inversión o de un fondo concursable | `ejecucion` (capacidad del equipo de entregar) |

Reglas:
1. **El marco no se inventa.** Cada requisito lleva una cita textual del marco verificada por código (`pnpm marco dominios/<id>`).
2. Si no hay una norma formal (startup), el marco puede ser una lista de criterios escrita y aprobada por el usuario: igual se versiona con sha256.
3. Los riesgos de la taxonomía del núcleo que el marco no cubre se muestran como «sin marco».
4. La escala de severidad la entrega el usuario por dominio.

Crear uno: copiar `_plantilla/`, poner el PDF del marco y pedir al agente `marco-referencia` que extraiga los requisitos.
