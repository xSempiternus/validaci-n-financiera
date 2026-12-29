// Uso: pnpm demo-v2
// Construye la corrida de DEMOSTRACIÓN del IAPE ficticio v2 (versión corregida) para probar el seguimiento:
// toma las salidas de la revisión 2026-12-21-iape-austral, aplica a las citas los mismos cambios del documento
// (CAMBIOS_V2) y los ajustes escritos a mano en data/fixtures/iape-austral/ajustes-v2.yaml, y consolida contra el
// PDF v2 verificando cada cita por código. Falla si alguna cita no verifica o falta algún requisito.
// Es determinista: la fecha es fija y no hay llamadas a modelos.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { parse } from "yaml";
import { cargarDominio } from "@vf/core";
import { cargarRequisitos } from "@vf/marco";
import { ingerirPdf, CAMBIOS_V2 } from "@vf/ingesta";
import { consolidar } from "../src/index.js";

const BASE = "data/corridas/2026-12-21-iape-austral";
const ID = "2026-12-29-iape-austral-v2";
const PDF = "data/fixtures/iape-austral/iape-banco-austral-demo-v2.pdf";
const FECHA = "2026-12-29T12:00:00.000Z";

type Cita = { pagina: number; cita: string };
type Item = { requisitoId: string; cumple: string; evidencias: Cita[]; observacion: string; busquedaAusencia?: string | null; supuestos?: string[] };
type Inc = { id: string; tipo: string; descripcion: string; evidencias: Cita[] };
interface Ajustes {
  veredictos: Record<string, Partial<Pick<Item, "cumple" | "evidencias" | "observacion" | "busquedaAusencia">>>;
  coherencia: { quitar: string[]; ajustar: Record<string, Partial<Pick<Inc, "descripcion" | "evidencias">>> };
}

const ajustes = parse(readFileSync("data/fixtures/iape-austral/ajustes-v2.yaml", "utf8")) as Ajustes;
const base = JSON.parse(readFileSync(join(BASE, "corrida.json"), "utf8"));
const dominio = cargarDominio(`dominios/${base.dominio}`);
const reqs = cargarRequisitos(dominio).requisitos;
const bytes = readFileSync(PDF);
const doc = await ingerirPdf(bytes, PDF.split("/").pop()!);

/** Mismo texto nuevo que el documento: los cambios se aplican también a las citas que los contienen. */
const aplicarCambios = (c: Cita): Cita => {
  let cita = c.cita.replace(/\s+/g, " ");
  for (const k of CAMBIOS_V2) if (k.pagina === c.pagina) cita = cita.replace(k.antes, k.despues);
  // «El Directorio fija…» → la cita parcial de C03 empieza en «Directorio»: se corta a lo que sigue igual.
  if (c.pagina === 6 && cita.startsWith("Directorio fija")) cita = cita.replace(/^Directorio /, "");
  return { pagina: c.pagina, cita };
};

const usados = new Set<string>();
const dirAg = join(BASE, "agentes");
const archivos = readdirSync(dirAg).filter((f) => /^salida-[A-Z]\.json$/.test(f)).sort();
const salidas = archivos.map((f) => {
  const items = (JSON.parse(readFileSync(join(dirAg, f), "utf8")) as Item[]).map((it) => {
    const a = ajustes.veredictos[it.requisitoId];
    if (a) usados.add(it.requisitoId);
    return { ...it, ...a, evidencias: (a?.evidencias ?? it.evidencias).map(aplicarCambios) };
  });
  return { grupo: f.slice(7, -5), archivo: f, items };
});
const sinUsar = Object.keys(ajustes.veredictos).filter((k) => !usados.has(k));
if (sinUsar.length) throw new Error(`ajustes para requisitos que no están en las salidas: ${sinUsar.join(", ")}`);

const coh = (JSON.parse(readFileSync(join(dirAg, "salida-coherencia.json"), "utf8")) as Inc[])
  .filter((i) => !ajustes.coherencia.quitar.includes(i.id))
  .map((i) => ({ ...i, ...ajustes.coherencia.ajustar[i.id], evidencias: (ajustes.coherencia.ajustar[i.id]?.evidencias ?? i.evidencias).map(aplicarCambios) }));

const c = consolidar(doc.id, doc.paginas, reqs.map((r) => r.id), salidas, coh);
const problemas = [
  ...c.faltantes.map((r) => `falta ${r}`),
  ...c.rechazados.map((r) => `rechazado ${r.requisitoId}: ${r.motivo}`),
  ...c.citasFallidas.map((f) => `cita no verifica ${f.requisitoId} p${f.pagina}: «${f.cita}»`),
  ...c.incoherencias.filter((i) => !i.citasVerificadas).map((i) => `incoherencia ${i.id} con citas que no verifican`),
];
if (problemas.length) { console.error(problemas.join("\n")); process.exit(1); }

const conteo: Record<string, number> = {};
for (const v of c.veredictos) conteo[v.cumple] = (conteo[v.cumple] ?? 0) + 1;
const corrida = {
  id: ID,
  fecha: FECHA,
  ejecutor: "Demostración construida, no corrida de agentes: veredictos de la revisión 2026-12-21 donde el texto no cambió y ajustes escritos a mano (data/fixtures/iape-austral/ajustes-v2.yaml). Citas verificadas por código contra el PDF v2.",
  dominio: dominio.id,
  documento: { id: doc.id, archivo: PDF, nombre: "IAPE Banco Austral Demo v2 (corregido).pdf", sha256: createHash("sha256").update(bytes).digest("hex"), paginas: doc.paginas.length },
  grupos: archivos,
  conteo,
  consolidado: c,
  metricas: null,
};
const dir = join("data/corridas", ID);
mkdirSync(join(dir, "agentes"), { recursive: true });
for (const s of salidas) writeFileSync(join(dir, "agentes", s.archivo), JSON.stringify(s.items, null, 1));
writeFileSync(join(dir, "agentes", "salida-coherencia.json"), JSON.stringify(coh, null, 1));
writeFileSync(join(dir, "corrida.json"), JSON.stringify(corrida, null, 1));
console.log(`${ID}: ${c.veredictos.length}/${reqs.length} veredictos, ${c.incoherencias.length} incoherencias, 0 citas fallidas.`);
console.log(Object.entries(conteo).map(([k, v]) => `${k} ${v}`).join(" · "));
