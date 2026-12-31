import ExcelJS from "exceljs";
import { AlignmentType, Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { borradoresHallazgos, hallazgosAprobados, mapaNorma, NOMBRE_ESTADO, type Borrador, type SeccionCobertura, type FilaMapa, type IncoherenciaH, type RevisionH, type Seguimiento, type VeredictoH } from "@vf/core";

export interface RequisitoX { id: string; seccion: string; familia: string; resumen: string; revisar: string }
export interface VeredictoX extends VeredictoH { busquedaAusencia: string | null; evidencias: { pagina: number; cita: string; verificada?: boolean; metodo?: string }[] }
export interface CorridaX {
  id: string; fecha: string; ejecutor: string; dominio: string;
  documento: { id: string; archivo: string; nombre?: string; sha256: string; paginas: number };
  consolidado: { veredictos: VeredictoX[]; incoherencias: IncoherenciaH[] };
}
export interface ContextoX {
  corrida: CorridaX;
  requisitos: RequisitoX[];
  /** Secciones del marco (cobertura de requisitos.yaml). Si viene, el Excel suma la hoja «Mapa de la norma». */
  cobertura?: SeccionCobertura[];
  revisiones: Record<string, RevisionH>;
  dominio: { id: string; nombre: string; emisor: string | null; referencia: string | null; version: string | null; sha256: string | null; escala: { niveles: { nombre: string }[] } | null };
  /** Si viene, el Excel suma las hojas de seguimiento contra la revisión anterior. */
  seguimiento?: Seguimiento;
}

/** Columnas del entregable, en este orden (las pidió el usuario). */
export const columnasMatriz = (emisor: string | null) => [`Sección ${emisor ?? "del marco"}`, "Resumen", "Qué revisar", "Cumple", "Evidencia (página)", "Observaciones"];

export interface FilaMatriz { seccion: string; resumen: string; revisar: string; cumple: string; evidencia: string; observaciones: string }

/** Una fila por requisito del marco. Sin veredicto ⇒ «Sin veredicto» (nunca se rellena). */
export function filasMatriz(x: ContextoX): FilaMatriz[] {
  const vs = new Map(x.corrida.consolidado.veredictos.map((v) => [v.requisitoId, v]));
  return x.requisitos.map((r) => {
    const v = vs.get(r.id);
    const evidencia = (v?.evidencias ?? [])
      .map((e) => `p. ${e.pagina}: «${e.cita}»${e.verificada ? "" : " [CITA NO VERIFICADA]"}`)
      .join("\n");
    const obs = [v?.observacion ?? "", v && v.cumple === "No" && !v.evidencias.some((e) => e.verificada) && v.busquedaAusencia ? `Búsqueda: ${v.busquedaAusencia}` : ""].filter(Boolean).join("\n");
    return { seccion: `${r.id} · ${r.seccion}`, resumen: r.resumen, revisar: r.revisar, cumple: v?.cumple ?? "Sin veredicto", evidencia, observaciones: obs };
  });
}

/** Severidad solo con la escala del dominio; sin escala, «pendiente». */
const nombreDoc = (x: ContextoX) => x.corrida.documento.nombre ?? x.corrida.documento.archivo.split(/[\\/]/).pop()!;
const severidad = (x: ContextoX) => (x.dominio.escala ? "por asignar (escala del dominio)" : "pendiente (sin escala entregada)");

export interface HallazgoInforme extends Borrador { nota: string; severidad: string }
export function hallazgosParaInforme(x: ContextoX): HallazgoInforme[] {
  return hallazgosAprobados(borradoresHallazgos(x.corrida), x.revisiones).map((h) => ({ ...h, severidad: severidad(x) }));
}

const COLOR: Record<string, string> = { "Sí": "FFD6F5E6", "Sí, con observaciones": "FFFFF3C4", "No": "FFFFD9D9", "No aplica": "FFE8E8E8" };

export async function excelMatriz(x: ContextoX): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "VALIDA";
  wb.created = new Date(x.corrida.fecha);

  const m = wb.addWorksheet("Matriz", { views: [{ state: "frozen", ySplit: 1 }] });
  m.columns = columnasMatriz(x.dominio.emisor).map((h, i) => ({ header: h, width: [22, 48, 40, 20, 60, 60][i] }));
  for (const f of filasMatriz(x)) {
    const row = m.addRow([f.seccion, f.resumen, f.revisar, f.cumple, f.evidencia, f.observaciones]);
    row.alignment = { vertical: "top", wrapText: true };
    const c = COLOR[f.cumple];
    if (c) row.getCell(4).fill = { type: "pattern", pattern: "solid", fgColor: { argb: c } };
  }
  m.getRow(1).font = { bold: true };
  m.autoFilter = { from: "A1", to: "F1" };

  if (x.cobertura) hojaMapa(wb, x, x.cobertura);

  const h = wb.addWorksheet("Hallazgos aprobados");
  h.columns = [
    { header: "Clave", width: 14 }, { header: "Tipo", width: 16 }, { header: "Requisitos", width: 18 },
    { header: "Descripción", width: 70 }, { header: "Evidencia (página)", width: 60 }, { header: "Severidad", width: 26 }, { header: "Nota del revisor", width: 40 },
  ];
  for (const a of hallazgosParaInforme(x))
    h.addRow([a.clave, a.tipo, a.requisitos.join(", "), a.texto, a.evidencias.map((e) => `p. ${e.pagina}: «${e.cita}»`).join("\n"), a.severidad, a.nota]).alignment = { vertical: "top", wrapText: true };
  h.getRow(1).font = { bold: true };

  if (x.seguimiento) hojasSeguimiento(wb, x, x.seguimiento);

  const t = wb.addWorksheet("Trazabilidad");
  t.columns = [{ header: "Campo", width: 28 }, { header: "Valor", width: 90 }];
  const bs = borradoresHallazgos(x.corrida);
  const rev = (e: string) => bs.filter((b) => (x.revisiones[b.clave]?.estado ?? "pendiente") === e).length;
  for (const [k, v] of [
    ["Corrida", x.corrida.id], ["Fecha", x.corrida.fecha], ["Ejecutor", x.corrida.ejecutor],
    ["Documento", nombreDoc(x)], ["SHA-256 documento", x.corrida.documento.sha256], ["Páginas", String(x.corrida.documento.paginas)],
    ["Dominio", `${x.dominio.id} · ${x.dominio.nombre}`], ["Marco", [x.dominio.referencia, x.dominio.version].filter(Boolean).join(" · ")], ["SHA-256 marco", x.dominio.sha256 ?? "—"],
    ["Requisitos", String(x.requisitos.length)], ["Veredictos", String(x.corrida.consolidado.veredictos.length)],
    ["Borradores de hallazgo", `${bs.length} (aprobados ${rev("aprobado")}, rechazados ${rev("rechazado")}, pendientes ${rev("pendiente")})`],
    ["Regla", "Solo hallazgos aprobados por el revisor pasan al informe. Toda evidencia fue verificada por código en su página."],
    ...(x.seguimiento ? [["Seguimiento contra", `${x.seguimiento.anterior.id} (${x.seguimiento.anterior.fecha.slice(0, 10)})`]] : []),
  ]) t.addRow([k, v]);
  t.getRow(1).font = { bold: true };

  return Buffer.from(await wb.xlsx.writeBuffer());
}

const CLASES_HOJA = ["No", "Sí, con observaciones", "Sí", "No aplica", "Sin veredicto"] as const;

/** Hoja «Mapa de la norma»: una fila por parte (en negrita) y por sección, con sus veredictos contados. */
function hojaMapa(wb: ExcelJS.Workbook, x: ContextoX, cobertura: SeccionCobertura[]) {
  const mapa = mapaNorma(cobertura, x.requisitos, x.corrida.consolidado.veredictos);
  const h = wb.addWorksheet("Mapa de la norma", { views: [{ state: "frozen", ySplit: 1 }] });
  h.columns = [
    { header: `Sección ${x.dominio.emisor ?? "del marco"}`, width: 52 }, { header: "Páginas", width: 10 }, { header: "Requisitos", width: 11 },
    ...CLASES_HOJA.map((k) => ({ header: k, width: k.length > 6 ? 14 : 8 })),
    { header: "% con observación", width: 12 }, { header: "Requisitos con «No»", width: 50 }, { header: "Nota", width: 50 },
  ];
  const pags = (p: [number, number]) => (p[0] === p[1] ? `${p[0]}` : `${p[0]}–${p[1]}`);
  const conNo = (s: FilaMapa) => s.requisitos.filter((q) => q.cumple === "No").map((q) => q.id).join(", ");
  const nota = (s: FilaMapa) => (s.estado === "no exigible" ? `No exigible: ${s.nota}` : s.nota ?? "");
  const pctObs = (obs: number, total: number) => (total ? Math.round((100 * obs) / total) / 100 : null);
  for (const p of mapa.partes) {
    const fila = h.addRow([`${p.parte}. ${p.titulo}`, pags(p.paginas), p.total, ...CLASES_HOJA.map((k) => p.conteo[k]), pctObs(p.conObservacion, p.total), "", ""]);
    fila.font = { bold: true };
    fila.getCell(9).numFmt = "0%";
    if (p.secciones.length === 1) { fila.getCell(10).value = conNo(p.secciones[0]!); fila.getCell(11).value = nota(p.secciones[0]!); continue; }
    for (const s of p.secciones) {
      const r = h.addRow([`   ${s.seccion}`, pags(s.paginas), s.total, ...CLASES_HOJA.map((k) => s.conteo[k]), pctObs(s.conObservacion, s.total),
        conNo(s), nota(s)]);
      r.getCell(9).numFmt = "0%";
    }
  }
  const t = h.addRow(["Total", "", mapa.total, ...CLASES_HOJA.map((k) => mapa.conteo[k]), pctObs(mapa.conteo.No + mapa.conteo["Sí, con observaciones"], mapa.total), "", mapa.sinSeccion.length ? `Requisitos sin sección en la cobertura: ${mapa.sinSeccion.join(", ")}` : ""]);
  t.font = { bold: true };
  t.getCell(9).numFmt = "0%";
  h.eachRow((r) => { r.alignment = { vertical: "top", wrapText: true }; });
  h.getRow(1).font = { bold: true };
  for (const [k, c] of [[4, "No"], [5, "Sí, con observaciones"], [6, "Sí"], [7, "No aplica"]] as const) h.getRow(1).getCell(k).fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLOR[c]! } };
}

const COLOR_SEG: Record<string, string> = { resuelta: "FFD6F5E6", mejoro: "FFE6F4D0", abierta: "FFFFF3C4", empeoro: "FFFFD9D9", nueva: "FFFFE2C6" };
const citas = (ev: { pagina: number; cita: string }[]) => ev.map((e) => `p. ${e.pagina}: «${e.cita}»`).join("\n");

/** Hojas «Seguimiento» (una fila por requisito) y «Seguimiento hallazgos» (aprobados antes e incoherencias). */
function hojasSeguimiento(wb: ExcelJS.Workbook, x: ContextoX, s: Seguimiento) {
  const req = new Map(x.requisitos.map((r) => [r.id, r]));
  const h = wb.addWorksheet("Seguimiento", { views: [{ state: "frozen", ySplit: 1 }] });
  h.columns = [
    { header: "Requisito", width: 22 }, { header: "Estado", width: 16 }, { header: `Antes (${s.anterior.fecha.slice(0, 10)})`, width: 20 }, { header: `Ahora (${s.actual.fecha.slice(0, 10)})`, width: 20 },
    { header: "Observación anterior", width: 60 }, { header: "Observación actual", width: 60 }, { header: "Evidencia actual (página)", width: 55 },
  ];
  for (const f of s.filas) {
    const r = req.get(f.requisitoId);
    const row = h.addRow([`${f.requisitoId}${r ? ` · ${r.seccion}` : ""}`, NOMBRE_ESTADO[f.estado], f.antes?.cumple ?? "Sin veredicto", f.ahora?.cumple ?? "Sin veredicto",
      f.antes?.observacion ?? "", f.ahora?.observacion ?? "", citas(f.ahora?.evidencias ?? [])]);
    row.alignment = { vertical: "top", wrapText: true };
    const c = COLOR_SEG[f.estado];
    if (c) row.getCell(2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: c } };
  }
  h.getRow(1).font = { bold: true };
  h.autoFilter = { from: "A1", to: "G1" };

  const g = wb.addWorksheet("Seguimiento hallazgos");
  g.columns = [{ header: "Hallazgo anterior", width: 18 }, { header: "Tipo", width: 16 }, { header: "Estado", width: 16 }, { header: "Descripción anterior", width: 60 }, { header: "Evidencia anterior", width: 50 }, { header: "Ahora", width: 60 }];
  for (const a of s.hallazgos)
    g.addRow([a.clave, a.tipo, a.estado.replace("-", " "), a.texto, citas(a.evidenciasAntes), a.motivo]).alignment = { vertical: "top", wrapText: true };
  if (!s.hallazgos.length) g.addRow(["—", "", "", "La revisión anterior no tiene hallazgos aprobados.", "", ""]);
  g.addRow([]);
  g.addRow(["Incoherencia", "Tipo", "Estado", "Descripción", "Evidencia", "Ahora"]).font = { bold: true };
  for (const i of s.incoherencias) {
    const b = i.antes ?? i.ahora!;
    g.addRow([i.antes ? i.antes.id : `nueva ${i.ahora!.id}`, b.tipo, i.estado.replace("-", " "), b.descripcion, citas(b.evidencias), i.ahora && i.antes ? `${i.ahora.id}: ${i.ahora.descripcion}` : ""]).alignment = { vertical: "top", wrapText: true };
  }
  g.getRow(1).font = { bold: true };
}

export class SinAprobados extends Error {
  constructor(public pendientes = 0) {
    super(pendientes ? `Quedan ${pendientes} hallazgos en borrador: apruébalos o recházalos antes del informe.` : "No hay hallazgos aprobados: el informe exige revisión humana previa.");
  }
}

/** Borradores sin decisión del revisor. */
export const pendientesDeRevision = (x: Pick<ContextoX, "corrida" | "revisiones">) =>
  borradoresHallazgos(x.corrida).filter((b) => (x.revisiones[b.clave]?.estado ?? "pendiente") === "pendiente").length;

/** Informe Word. Plantilla provisional hasta que el usuario entregue la suya. */
export async function wordInforme(x: ContextoX): Promise<Buffer> {
  const pend = pendientesDeRevision(x);
  if (pend) throw new SinAprobados(pend);
  const hs = hallazgosParaInforme(x);
  if (!hs.length) throw new SinAprobados();
  const p = (t: string, o: { bold?: boolean; italics?: boolean; size?: number } = {}) => new Paragraph({ children: [new TextRun({ text: t, ...o })], spacing: { after: 120 } });
  const conteo: Record<string, number> = {};
  for (const v of x.corrida.consolidado.veredictos) conteo[v.cumple] = (conteo[v.cumple] ?? 0) + 1;
  const celda = (t: string, bold = false) => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: t, bold })] })] });

  const doc = new Document({
    creator: "VALIDA",
    title: `Informe de revisión · ${x.corrida.id}`,
    sections: [{
      children: [
        new Paragraph({ text: "Informe de revisión", heading: HeadingLevel.TITLE }),
        p("Plantilla provisional: se reemplaza por la plantilla Word del usuario cuando la entregue.", { italics: true, size: 18 }),
        new Paragraph({ text: "1. Alcance", heading: HeadingLevel.HEADING_1 }),
        p(`Documento revisado: ${nombreDoc(x)} (${x.corrida.documento.paginas} págs., SHA-256 ${x.corrida.documento.sha256.slice(0, 16)}…).`),
        p(`Marco: ${x.dominio.nombre}${x.dominio.version ? ` · ${x.dominio.version}` : ""}.`),
        p(`Corrida ${x.corrida.id} del ${x.corrida.fecha.slice(0, 10)}. ${x.requisitos.length} requisitos evaluados.`),
        new Paragraph({ text: "2. Resultado", heading: HeadingLevel.HEADING_1 }),
        new Table({
          width: { size: 60, type: WidthType.PERCENTAGE },
          rows: [new TableRow({ children: [celda("Veredicto", true), celda("Requisitos", true)] }),
            ...["Sí", "Sí, con observaciones", "No", "No aplica"].map((k) => new TableRow({ children: [celda(k), celda(String(conteo[k] ?? 0))] }))],
        }),
        new Paragraph({ text: "3. Hallazgos aprobados", heading: HeadingLevel.HEADING_1 }),
        ...hs.flatMap((h, i) => [
          new Paragraph({ text: `H${String(i + 1).padStart(2, "0")} · ${h.titulo} (${h.tipo})`, heading: HeadingLevel.HEADING_2 }),
          p(h.texto),
          ...h.evidencias.map((e) => new Paragraph({ children: [new TextRun({ text: `p. ${e.pagina}: «${e.cita}»`, italics: true })], indent: { left: 400 }, spacing: { after: 80 } })),
          p(`Severidad: ${h.severidad}.`, { bold: true }),
          ...(h.nota ? [p(`Nota del revisor: ${h.nota}`)] : []),
        ]),
        new Paragraph({ text: "4. Trazabilidad", heading: HeadingLevel.HEADING_1 }),
        p("Cada cita fue verificada por código (coincidencia exacta o normalizada en la página indicada). Solo se incluyen hallazgos aprobados por el revisor. El detalle por requisito está en la matriz Excel de la misma corrida."),
        new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `Generado por VALIDA · ${new Date().toISOString().slice(0, 10)}`, size: 16 })] }),
      ],
    }],
  });
  return Buffer.from(await Packer.toBuffer(doc));
}
