import { crearApp } from "./app.js";
import { llamadorClaude, hayCredenciales } from "@vf/agentes/claude";

const host = process.env.HOST ?? "127.0.0.1";
const token = process.env.VALIDA_TOKEN || null;
const local = host === "127.0.0.1" || host === "localhost" || host === "::1";
if (!local && (!token || token.length < 24)) {
  console.error("Fuera de localhost se exige VALIDA_TOKEN (≥24 caracteres). Ej.: VALIDA_TOKEN=$(openssl rand -hex 24)");
  process.exit(2);
}
const app = crearApp({ token, llamador: hayCredenciales() ? llamadorClaude() : null });
const puerto = Number(process.env.PUERTO ?? 4000);
await app.listen({ host, port: puerto });
console.log(`VALIDA en http://${host}:${puerto}${token ? " (protegida con token)" : ""} · agentes: ${hayCredenciales() ? "habilitados" : "sin credenciales"}`);
