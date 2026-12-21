// Uso: pnpm corrida <dir-salidas> <id-corrida>
// Consolida las salidas de los agentes (salida-*.json y salida-coherencia.json), verifica citas por código,
// mide contra la verdad del fixture y escribe data/corridas/<id>/{corrida.json, informe.md}.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { cargarDominio, Verdad } from "@vf/core";
import { cargarRequisitos } from "@vf/marco";
import { ingerirPdf } from "@vf/ingesta";
import { consolidar, medir } from "../src/index.js";

const [dir, id] = process.argv.slice(2);
if (!dir || !id) { console.error("Uso: pnpm corrida <dir-salidas> <id-corrida>"); process.exit(2); }

const verdad = Verdad.parse(parse(readFileSync("data/fixtures/iape-austral/verdad.yaml", "utf8")));
const dominio = cargarDominio(`dominios/${verdad.dominio}`);
const reqs = cargarRequisitos(dominio).requisitos;
const doc = await ingerirPdf(readFileSync(verdad.documento.archivo), verdad.documento.archivo.split("/").pop()!);

const archivos = readdirSync(dir).filter((f) => /^salida-[A-Z]\.json$/.test(f)).sort();
const salidas = archivos.map((f) => ({ grupo: f.slice(7, -5), items: JSON.parse(readFileSync(join(dir, f), "utf8")) as unknown[] }));
let incoherencias: unknown[] = [];
try { incoherencias = JSON.parse(readFileSync(join(dir, "salida-coherencia.json"), "utf8")); } catch { /* opcional */ }

const c = consolidar(doc.id, doc.paginas, reqs.map((r) => r.id), salidas, incoherencias);
const m = medir(verdad, c);
const conteo: Record<string, number> = {};
for (const v of c.veredictos) conteo[v.cumple] = (conteo[v.cumple] ?? 0) + 1;

const salida = {
  id,
  fecha: new Date().toISOString(),
  ejecutor: "Claude Code (sesión) con subagentes especialistas sin acceso a la verdad de terreno",
  dominio: dominio.id,
  documento: { id: doc.id, archivo: verdad.documento.archivo, sha256: verdad.documento.sha256, paginas: doc.paginas.length },
  grupos: archivos,
  conteo,
  consolidado: c,
  metricas: m,
};
mkdirSync(`data/corridas/${id}`, { recursive: true });
writeFileSync(`data/corridas/${id}/corrida.json`, JSON.stringify(salida, null, 1));

const pct = (x: number) => `${(100 * x).toFixed(0)}%`;
const md = [
  `# Corrida ${id}`,
  ``,
  `Documento: ${verdad.documento.archivo} (${doc.paginas.length} págs., ficticio). Dominio: ${dominio.id}.`,
  ``,
  `| Métrica | Valor | Criterio |`,
  `|---|---|---|`,
  `| Requisitos con veredicto | ${c.veredictos.length}/${reqs.length} | 100% |`,
  `| Veredictos rechazados por reglas | ${c.rechazados.length} | 0 |`,
  `| Citas que no verifican | ${c.citasFallidas.length} | 0 |`,
  `| Recall sobre defectos sembrados | ${pct(m.recall)} (${m.verdaderosPositivos}/${verdad.defectos.length}) | ≥80% |`,
  `| Precisión | ${pct(m.precision)} | ≥80% |`,
  `| Exactitud en requisitos evaluados | ${pct(m.exactitudEvaluados)} | — |`,
  ``,
  `Veredictos: ${Object.entries(conteo).map(([k, v]) => `${k} ${v}`).join(" · ")}`,
  ``,
  `## Defectos sembrados`,
  `| Defecto | Tipo | Requisitos | Esperado | Obtenido | Detectado |`,
  `|---|---|---|---|---|---|`,
  ...m.defectos.map((d) => `| ${d.id} | ${d.tipo} | ${d.requisitos.join(", ") || "coherencia"} | ${d.esperado.join(" o ")} | ${d.obtenido} | ${d.detectado ? "sí" : "**no**"} |`),
  ``,
  `## Controles (el documento cumple)`,
  `| Requisito | Esperado | Obtenido | Correcto |`,
  `|---|---|---|---|`,
  ...m.controles.map((k) => `| ${k.requisito} | ${k.esperado.join(" o ")} | ${k.obtenido} | ${k.correcto ? "sí" : "**no**"} |`),
  ``,
  `## Falsos positivos`,
  ...(m.falsosPositivos.length ? m.falsosPositivos.map((f) => `- ${f.tipo} ${f.ref}: ${f.detalle}`) : ["Ninguno."]),
  ``,
  `## Problemas de consolidación`,
  `- Faltantes: ${c.faltantes.join(", ") || "ninguno"}`,
  `- Rechazados: ${c.rechazados.map((r) => `${r.requisitoId} (${r.motivo})`).join("; ") || "ninguno"}`,
  `- Citas fallidas: ${c.citasFallidas.map((f) => `${f.requisitoId} p${f.pagina}`).join(", ") || "ninguna"}`,
  `- Fuera de la verdad (no medidos): ${m.noEvaluados.total} requisitos (${Object.entries(m.noEvaluados.porVeredicto).map(([k, v]) => `${k} ${v}`).join(", ")})`,
  ``,
].join("\n");
writeFileSync(`data/corridas/${id}/informe.md`, md);
console.log(md.split("\n").slice(0, 16).join("\n"));
