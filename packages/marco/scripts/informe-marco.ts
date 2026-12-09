/** Genera docs/requisitos-<dominio>.md para revisión humana (incluye la muestra de 20). Uso: pnpm marco dominios/cmf-ran-21-13 */
import { readFileSync, writeFileSync } from "node:fs";
import { cargarDominio } from "@vf/core";
import { ingerirPdf } from "@vf/ingesta";
import { cargarRequisitos, auditarMarco } from "../src/index.js";

const dir = process.argv[2] ?? "dominios/cmf-ran-21-13";
const d = cargarDominio(dir);
const a = cargarRequisitos(d);
const doc = await ingerirPdf(readFileSync(d.marco.archivo!), d.marco.archivo!);
const inf = auditarMarco(d, a, doc.paginas);
const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

// Muestra estratificada por familia, determinista (semilla fija), 20 requisitos.
let semilla = 2113;
const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
const porFam = new Map<string, typeof a.requisitos>();
for (const r of a.requisitos) porFam.set(r.familia, [...(porFam.get(r.familia) ?? []), r]);
const muestra: typeof a.requisitos = [];
const N = 20;
const fams = [...porFam.keys()];
const cuota = new Map(fams.map((f) => [f, Math.max(1, Math.round((N * porFam.get(f)!.length) / a.requisitos.length))]));
while ([...cuota.values()].reduce((x, y) => x + y, 0) > N) { const f = fams.reduce((x, y) => (cuota.get(x)! >= cuota.get(y)! ? x : y)); cuota.set(f, cuota.get(f)! - 1); }
while ([...cuota.values()].reduce((x, y) => x + y, 0) < N) { const f = fams.reduce((x, y) => (porFam.get(x)!.length - cuota.get(x)! >= porFam.get(y)!.length - cuota.get(y)! ? x : y)); cuota.set(f, cuota.get(f)! + 1); }
for (const f of fams) {
  const pool = [...porFam.get(f)!];
  for (let k = 0; k < cuota.get(f)!; k++) muestra.push(pool.splice(Math.floor(azar() * pool.length), 1)[0]!);
}
const orden = new Map(a.requisitos.map((r, i) => [r.id, i]));
muestra.sort((x, y) => orden.get(x.id)! - orden.get(y.id)!);

const fila = (r: (typeof a.requisitos)[number]) => `| ${r.id} | ${esc(r.seccion)} | ${esc(r.resumen)} | ${esc(r.revisar)} | ${r.familia} | p. ${r.pagina}: «${esc(r.cita)}» |`;
const cab = "| ID | Sección CMF | Resumen | Qué revisar | Familia | Cita verificada |\n|---|---|---|---|---|---|";
const md = `# Requisitos · ${d.nombre}

Generado por \`pnpm marco ${dir}\`. No editar a mano: la fuente es \`${dir}/requisitos.yaml\`.

- Fuente: \`${d.marco.archivo}\` · sha256 \`${d.marco.sha256}\` · ${d.marco.version}
- **Auditoría por código: ${inf.ok ? "OK" : "CON ERRORES"}** · requisitos ${inf.totalRequisitos} · citas verificadas ${inf.citasVerificadas}/${inf.totalRequisitos} · páginas sin cobertura ${inf.paginasSinCobertura.length} · familias inválidas ${inf.familiasInvalidas.length} · IDs duplicados ${inf.idsDuplicados.length}

| Familia | Requisitos |
|---|---:|
${Object.entries(inf.porFamilia).map(([f, n]) => `| ${f} | ${n} |`).join("\n")}

## Muestra para revisión del usuario (${muestra.length}, estratificada por familia)
Marca cada uno como correcto o indica la corrección (resumen, qué revisar o familia). Criterio de aceptación: ≥ 95% correctos.

${cab}
${muestra.map(fila).join("\n")}

## Observaciones sobre la propia norma
| ID | Página | Cita | Observación |
|---|---|---|---|
${a.observacionesMarco.map((o) => `| ${o.id} | ${o.pagina} | «${esc(o.cita)}» | ${esc(o.observacion)} |`).join("\n")}

## Supuestos registrados
| ID | Qué falta | Supuesto usado | Por qué | Alternativa | Efecto |
|---|---|---|---|---|---|
${a.supuestos.map((s) => `| ${s.id} | ${esc(s.queFalta)} | ${esc(s.supuestoUsado)} | ${esc(s.porQue)} | ${esc(s.alternativa)} | ${esc(s.efecto)} |`).join("\n")}

## Cobertura por sección
| Sección | Páginas | Estado | Requisitos | Razón / nota |
|---|---|---|---:|---|
${a.cobertura.map((c) => `| ${esc(c.seccion)} | ${c.paginas[0]}–${c.paginas[1]} | ${c.estado} | ${inf.porSeccion[c.seccion] ?? 0} | ${esc(c.razon ?? c.nota ?? "")} |`).join("\n")}

## Todos los requisitos
${cab}
${a.requisitos.map(fila).join("\n")}
`;
const salida = `docs/requisitos-${d.id}.md`;
writeFileSync(salida, md);
console.log(`${salida}: ${inf.totalRequisitos} requisitos, auditoría ${inf.ok ? "OK" : "CON ERRORES"}`);
if (!inf.ok) process.exit(1);
