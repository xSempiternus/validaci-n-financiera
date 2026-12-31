# Guía de uso y distribución

## Qué hace
Automatiza la revisión que haría un experto en riesgo: contrasta un documento contra un marco (norma o política) requisito por requisito, con cita verificada por código, detecta incoherencias internas y propone hallazgos que **tú apruebas** antes del informe.

## Una base, dos formas de usarla
| Forma | Para qué | Cómo |
|---|---|---|
| **App de escritorio** (principal) | Trabajo diario, documentos de clientes. Todo queda en tu equipo. | Instalador `.dmg` (Mac), `.exe` (Windows) o `.AppImage` (Linux), desde GitHub Releases. |
| **PWA privada** (desde la app) | Revisar/aprobar hallazgos desde el celular u otro equipo. | En la app: VALIDA → Ajustes → *Acceso remoto*. Abre la dirección desde el teléfono **dentro de una red privada** (Tailscale/WireGuard), ingresa el token y «Agregar a pantalla de inicio». |

Por qué así: el motor (agentes, PDFs, verificador) corre en tu equipo; la PWA es solo una ventana remota a él. Los documentos no pasan por servidores de terceros salvo el endpoint de modelo que tú configures. No expongas el puerto a internet abierto: la red privada da el cifrado y el control de acceso de dispositivos; el token es la segunda llave.

## Flujo de trabajo
1. **+ Nuevo encargo**: arrastra el PDF (con texto, no escaneado) y elige el marco.
2. **Ejecutar agentes**: especialistas (Opus) por familia → verificador de citas (código; la cita que falla vuelve al especialista una vez) → coherencia (Sonnet). Requiere clave de la Claude API (Ajustes); sin clave el encargo queda creado pero no se ejecuta.
3. **Matriz / Mapa / Visor**: cada requisito con veredicto, cita y página resaltada en el documento y en la norma. El *Mapa de la norma* agrupa los veredictos por sección del marco (en el RAN 21-13: I a V y anexos, con páginas) y muestra dónde se concentran los «No»; al tocar una sección ves sus requisitos, cada uno abre su cita en el visor o todos juntos en la matriz filtrada por esa sección.
4. **Hallazgos**: aprueba o rechaza cada borrador. El Word se habilita cuando no quedan borradores y hay ≥1 aprobado.
5. **Seguimiento**: si ya revisaste otra versión del mismo documento o el del año anterior con el mismo marco, compara contra ella. Por requisito ves qué se *resolvió*, qué *mejoró* (de «No» a «Sí, con observaciones»), qué *sigue abierto*, qué *empeoró* y qué es *nuevo*, más qué pasó con los hallazgos que aprobaste en esa revisión y con sus incoherencias. El estado sale solo de los dos veredictos. *Excel con seguimiento* suma las hojas «Seguimiento» y «Seguimiento hallazgos». Ejemplo: el encargo «IAPE Banco Austral Demo v2 (corregido)» contra el original.
6. **Exportar**: *Excel* (Sección | Resumen | Qué revisar | Cumple | Evidencia (página) | Observaciones + hoja «Mapa de la norma» + hoja de hallazgos aprobados + trazabilidad) e *Informe Word* (plantilla provisional hasta que entregues la tuya; severidad «pendiente» hasta que entregues la escala).

## Clave de la API y privacidad
- Ajustes → *Agentes*: la clave se guarda cifrada con el llavero del sistema (Keychain / DPAPI / libsecret). Alternativa: variable `ANTHROPIC_API_KEY`.
- Usa una organización de Anthropic con el tratamiento de datos que tus clientes autoricen (p. ej. retención cero). La app no envía nada mientras no pulses *Ejecutar agentes*.

## Instalar (sin firma de código, por ahora)
- **macOS**: la primera vez, clic derecho sobre VALIDA → Abrir → Abrir.
- **Windows**: SmartScreen → «Más información» → «Ejecutar de todas formas».
- **Linux**: `chmod +x VALIDA-*.AppImage && ./VALIDA-*.AppImage`.
La firma (Apple Developer ID, certificado de Windows) elimina esos avisos; requiere cuentas pagadas.

## Publicar una versión
Automático: al llegar a main un cambio del número de versión en `apps/desktop/package.json`, la Action `escritorio` prueba, construye los tres instaladores y publica el release `vX.Y.Z` (público). Si esa versión ya existe, no hace nada. También se puede lanzar a mano (Actions → escritorio → Run workflow).

## Desarrollo
```
pnpm install
pnpm app            # motor + interfaz en http://127.0.0.1:4000
pnpm escritorio     # app de escritorio en modo desarrollo
pnpm instalador     # instalador para el sistema actual (apps/desktop/dist/instaladores)
VALIDA_TOKEN=$(openssl rand -hex 24) pnpm servidor   # modo servidor sin app (exige token)
```
