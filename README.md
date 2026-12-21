# Plataforma agéntica de validación de riesgo y cumplimiento
Revisión de riesgo y cumplimiento para cualquier organización (bancos, cajas de compensación, hospitales, software, startups). Núcleo genérico + paquetes de dominio. Piloto: CMF RAN 21-13.
- Reglas y estado: `CLAUDE.md` · Diseño: `ARQUITECTURA.md` · Plan: `PLAN.md` · Diagrama: `docs/arquitectura.html`
- `pnpm install && pnpm test`
- **Uso y distribución** (app de escritorio + PWA privada): `docs/GUIA-USO.md`
- Plataforma: `pnpm app` → http://127.0.0.1:4000 (compila el frontend y levanta la API que lo sirve). Desarrollo del frontend: `pnpm --filter @vf/api dev` + `pnpm --filter @vf/web dev` (http://localhost:5173).
