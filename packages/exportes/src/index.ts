import ExcelJS from "exceljs";
import { AlignmentType, Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { borradoresHallazgos, hallazgosAprobados, type Borrador, type IncoherenciaH, type RevisionH, type VeredictoH } from "@vf/core";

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
  revisiones: Record<string, RevisionH>;
  dominio: { id: string; nombre: string; emisor: string | null; referencia: string | null; version: string | null; sha256: string | null; escala: { niveles: { nombre: string }[] } | null };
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

  const h = wb.addWorksheet("Hallazgos aprobados");
  h.columns = [
    { header: "Clave", width: 14 }, { header: "Tipo", width: 16 }, { header: "Requisitos", width: 18 },
    { header: "Descripción", width: 70 }, { header: "Evidencia (página)", width: 60 }, { header: "Severidad", width: 26 }, { header: "Nota del revisor", width: 40 },
  ];
  for (const a of hallazgosParaInforme(x))
    h.addRow([a.clave, a.tipo, a.requisitos.join(", "), a.texto, a.evidencias.map((e) => `p. ${e.pagina}: «${e.cita}»`).join("\n"), a.severidad, a.nota]).alignment = { vertical: "top", wrapText: true };
  h.getRow(1).font = { bold: true };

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
  ]) t.addRow([k, v]);
  t.getRow(1).font = { bold: true };

  return Buffer.from(await wb.xlsx.writeBuffer());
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
