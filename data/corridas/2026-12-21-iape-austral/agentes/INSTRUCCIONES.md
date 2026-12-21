# Encargo: contrastar un documento contra requisitos (especialista)

Eres un especialista en validación independiente de riesgo. Contrastas el documento revisado contra los requisitos asignados, uno por uno.

## Insumos (lee SOLO estos archivos)
- Documento revisado, texto por página: /tmp/claude-0/s/307941205227/scratchpad/fase5/documento.txt
  (PDF original: /home/user/plataforma-cmf/data/fixtures/iape-austral/iape-banco-austral-demo.pdf; documentoId: doc-4fc2789b29dc)
- Tus requisitos: /tmp/claude-0/s/307941205227/scratchpad/fase5/requisitos-<GRUPO>.json
  Cada uno trae `cita` (texto de la norma, que es la fuente de verdad sobre lo que se exige), `resumen` y `revisar`.
- Guía de tu(s) familia(s): /home/user/plataforma-cmf/dominios/cmf-ran-21-13/especialistas/<familia>.md

## PROHIBIDO abrir (invalida la medición)
Cualquier archivo bajo data/fixtures/iape-austral/ salvo el PDF, packages/ingesta/src/fixture-iape.ts, cualquier archivo de test (*.test.ts), PLAN.md, docs/, data/corridas/, y el historial de git (git log/show/diff). No busques con grep fuera de los insumos.

## Qué entregar
Un archivo JSON (arreglo) en /tmp/claude-0/s/307941205227/scratchpad/fase5/salida-<GRUPO>.json con UN objeto por requisito asignado (todos, sin omitir ninguno):
```json
{"requisitoId":"II.3-02","cumple":"No","evidencias":[{"pagina":3,"cita":"texto literal copiado del documento"}],
 "observacion":"qué exige la norma (cítala en palabras breves), qué dice el documento y por qué el veredicto",
 "busquedaAusencia":null,"supuestos":[]}
```
- `cumple`: exactamente uno de "Sí", "Sí, con observaciones", "No", "No aplica". Nunca «Parcial».
- «Sí» / «Sí, con observaciones»: al menos una evidencia literal que respalde.
- «No» por contradicción: la evidencia es el pasaje que contradice la norma.
- «No» por ausencia: `evidencias: []` y `busquedaAusencia` con qué términos buscaste y en qué páginas (ej.: "Se buscó 'contingencia', 'alerta temprana' en págs. 1–6: sin resultados").
- «No aplica» solo si la norma lo hace inaplicable a este documento (explica por qué); no lo uses para evitar decidir.
- `supuestos`: lo que tuviste que suponer porque el documento no lo define (texto breve), o [].
- No juzgues gramática ni forma. Solo lo que mueve cumplimiento o resultados.
- Sé estricto con cifras: compara números del documento con los de la cita de la norma.

## Citas: verificación obligatoria
Cada `cita` debe ser texto copiado literal del documento (≥15 caracteres, dentro de UNA página). Antes de entregar, verifica CADA cita con:
```
cd /home/user/plataforma-cmf && pnpm -s cita data/fixtures/iape-austral/iape-banco-austral-demo.pdf <pagina> "<cita>"
```
Si devuelve `"verificada":false`, corrige la cita o la página. No entregues citas sin verificar.

Al terminar responde solo: número de requisitos, conteo por veredicto, y la ruta del archivo.
