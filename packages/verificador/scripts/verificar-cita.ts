// Uso: pnpm cita <pdf> <pagina> "<cita>"  → imprime el resultado del verificador (JSON).
import { readFileSync } from "node:fs";
import { ingerirPdf } from "@vf/ingesta";
import { verificarCita } from "../src/index.js";
const [pdf, pag, cita] = process.argv.slice(2);
if (!pdf || !pag || !cita) { console.error('Uso: pnpm cita <pdf> <pagina> "<cita>"'); process.exit(2); }
const doc = await ingerirPdf(readFileSync(pdf), pdf);
const r = verificarCita(doc.paginas, { pagina: Number(pag), cita });
console.log(JSON.stringify({ verificada: r.verificada, estado: r.estado, motivo: r.motivo ?? null, paginasDondeAparece: r.paginasDondeAparece }));
process.exit(r.verificada ? 0 : 1);
