# Guía de uso y distribución

## Qué hace
Automatiza la revisión que haría un experto en riesgo: contrasta un documento contra un marco (norma o política) requisito por requisito, con cita verificada por código, detecta incoherencias internas y propone hallazgos que **tú apruebas** antes del informe.

## Flujo (lo explica el tutorial dentro de la app)
1. **Resumen**: veredictos, cobertura de riesgos, métricas.
2. **Matriz**: una fila por requisito (Sección | Resumen | Qué revisar | Cumple | Evidencia | Observaciones).
3. **Visor**: abre la página citada con el texto resaltado (documento y norma).
4. **Hallazgos**: aprobar / rechazar con nota; solo lo aprobado va al informe.
5. **Agentes**: qué hizo cada especialista y con qué modelo.
6. **Dominios**: marcos disponibles y riesgos que cubren.

## Cómo se ejecuta hoy
```
pnpm install
pnpm app          # http://localhost:4000
```
Una corrida nueva se crea por comando (`pnpm corrida <dir-salidas> <id>`); «Nuevo encargo» desde la UI está pendiente.

## Distribución (recomendación)
| Opción | Veredicto |
|---|---|
| HTML suelto | No: necesita el backend (agentes, PDF, verificador) y los documentos de clientes no deben salir del equipo. |
| PWA | Ya incluida: con la app corriendo, el navegador permite «Instalar». Útil, pero sigue necesitando el servidor local. |
| **App de escritorio (Electron, como ADA Work)** | Siguiente paso: un instalador .dmg/.exe en GitHub Releases que trae servidor + UI. Local y privado. |
| Servidor propio del cliente | Para equipos: se despliega en su infraestructura con su endpoint de modelo autorizado. |
| Repo GitHub | Desarrollo y versiones, no el canal para el usuario final. |
