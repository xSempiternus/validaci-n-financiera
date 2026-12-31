import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { cargarDominio, borradoresHallazgos } from "@vf/core";
import { consolidar } from "@vf/comparador";
import { ingerirPdf } from "@vf/ingesta";
import { cargarRequisitos } from "@vf/marco";
import { excelMatriz, wordInforme, filasMatriz, columnasMatriz, hallazgosParaInforme, SinAprobados, type ContextoX } from "../src/index.js";

const corrida = JSON.parse(readFileSync("data/corridas/2026-12-21-iape-austral/corrida.json", "utf8"));
const d = cargarDominio("dominios/cmf-ran-21-13");
const base: Omit<ContextoX, "revisiones"> = {
  corrida, requisitos: cargarRequisitos(d).requisitos,
  dominio: { id: d.id, nombre: d.nombre, emisor: d.marco.emisor, referencia: d.marco.referencia, version: d.marco.version, sha256: d.marco.sha256, escala: d.escala },
};

describe("exportes", () => {
  it("matriz Excel con las 6 columnas pedidas y una fila por requisito", async () => {
    expect(columnasMatriz("CMF")).toEqual(["Sección CMF", "Resumen", "Qué revisar", "Cumple", "Evidencia (página)", "Observaciones"]);
    const buf = await excelMatriz({ ...base, revisiones: {} });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as never);
    const m = wb.getWorksheet("Matriz")!;
    expect(m.getRow(1).values).toEqual([undefined, ...columnasMatriz("CMF")]);
    expect(m.rowCount).toBe(1 + 168);
    const f = filasMatriz({ ...base, revisiones: {} }).find((x) => x.seccion.startsWith("II.3-02 "))!;
    expect(f.cumple).toBe("No");
    expect(f.evidencia).toMatch(/^p\. 3: «/);
    expect(f.evidencia).not.toContain("NO VERIFICADA");
  });

  it("hoja «Mapa de la norma»: una fila por parte y por sección, totales que cuadran con la corrida", async () => {
    const sin = new ExcelJS.Workbook();
    await sin.xlsx.load((await excelMatriz({ ...base, revisiones: {} })) as never);
    expect(sin.getWorksheet("Mapa de la norma")).toBeUndefined();

    const cobertura = cargarRequisitos(d).cobertura;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await excelMatriz({ ...base, cobertura, revisiones: {} })) as never);
    expect(wb.worksheets.map((w) => w.name).slice(0, 2)).toEqual(["Matriz", "Mapa de la norma"]);
    const h = wb.getWorksheet("Mapa de la norma")!;
    expect(h.getRow(1).values).toEqual([undefined, "Sección CMF", "Páginas", "Requisitos", "No", "Sí, con observaciones", "Sí", "No aplica", "Sin veredicto", "% con observación", "Requisitos con «No»", "Nota"]);
    // 8 filas de parte + las secciones de las partes con más de una (II: 11, III: 8) + total.
    expect(h.rowCount).toBe(1 + 8 + 19 + 1);
    const filas = Array.from({ length: h.rowCount }, (_, i) => h.getRow(i + 1).values as unknown[]);
    const total = filas.at(-1)!;
    expect(total.slice(1, 9)).toEqual(["Total", "", 168, 134, 20, 7, 7, 0]);
    const ii = filas.find((f) => String(f[1]).startsWith("II. "))!;
    expect(ii.slice(2, 8)).toEqual(["2–9", 72, 57, 11, 3, 1]);
    const v = filas.find((f) => String(f[1]).startsWith("V. "))!;
    expect(v[3]).toBe(0);
    expect(String(v[11])).toMatch(/^No exigible: No impone obligaciones/);
    const a1 = filas.find((f) => String(f[1]).startsWith("Anexo 1"))!;
    expect(String(a1[10]).split(", ")).toHaveLength(24);
  });

  it("solo hallazgos aprobados; sin escala la severidad queda «pendiente»", () => {
    const rev = { "II.3-02": { estado: "aprobado" as const, nota: "ok" }, "A1-17": { estado: "rechazado" as const, nota: "" }, "coh:C01": { estado: "aprobado" as const, nota: "" } };
    const hs = hallazgosParaInforme({ ...base, revisiones: rev });
    expect(hs.map((h) => h.clave).sort()).toEqual(["II.3-02", "coh:C01"]);
    expect(hs.every((h) => h.severidad.startsWith("pendiente"))).toBe(true);
  });

  it("Word: se niega con borradores pendientes o sin aprobados; con todo decidido genera un .docx", async () => {
    await expect(wordInforme({ ...base, revisiones: {} })).rejects.toThrow(/Quedan 77 hallazgos en borrador/);
    const todos = Object.fromEntries(borradoresHallazgos(corrida).map((b) => [b.clave, { estado: "rechazado" as const, nota: "" }]));
    await expect(wordInforme({ ...base, revisiones: todos })).rejects.toThrow(/No hay hallazgos aprobados/);
    const buf = await wordInforme({ ...base, revisiones: { ...todos, "II.3-02": { estado: "aprobado", nota: "" } } });
    expect(buf.subarray(0, 2).toString()).toBe("PK");
    expect(buf.length).toBeGreaterThan(5000);
  });
});

describe("QA de citas (fase 6)", () => {
  it("detecta 5/5 citas corruptas inyectadas y ninguna llega a un hallazgo", async () => {
    const doc = await ingerirPdf(readFileSync(corrida.documento.archivo), "iape.pdf");
    const dir = "data/corridas/2026-12-21-iape-austral/agentes";
    const salidas = ["A", "B", "C", "D"].map((g) => ({ grupo: g, items: JSON.parse(readFileSync(`${dir}/salida-${g}.json`, "utf8")) as any[] }));
    const conEv = salidas.flatMap((s) => s.items).filter((v) => v.evidencias.length && v.cumple !== "Sí" && v.cumple !== "Sí, con observaciones").slice(0, 5);
    const corruptas = [
      (c: string) => c.replace(/\d/, (d) => String((Number(d) + 1) % 10)) + (/\d/.test(c) ? "" : " adicional"), // cifra alterada
      (c: string) => c.split(" ").reverse().join(" "),                                                        // orden alterado
      (c: string) => c + " y lo aprueba el directorio",                                                      // cola inventada
      (c: string) => c.replace(/\b(\p{L}{5,})\b/u, "otrapalabra"),                                          // palabra cambiada
      (c: string) => "Según el documento, " + c.toLowerCase(),                                               // paráfrasis
    ];
    conEv.forEach((v, i) => { v.evidencias = [{ ...v.evidencias[0], cita: corruptas[i]!(v.evidencias[0].cita) }]; v.busquedaAusencia ??= "inyectado para QA"; });
    const reqs = cargarRequisitos(d).requisitos.map((r) => r.id);
    const c = consolidar(doc.id, doc.paginas, reqs, salidas, []);
    expect(new Set(c.citasFallidas.map((f) => f.requisitoId))).toEqual(new Set(conEv.map((v) => v.requisitoId)));
    const claves = new Set(borradoresHallazgos({ consolidado: c }).map((h) => h.clave));
    for (const v of conEv) expect(claves.has(v.requisitoId)).toBe(false);
  });
});

describe("exportes con seguimiento", () => {
  it("con revisión anterior suma las hojas «Seguimiento» y «Seguimiento hallazgos»", async () => {
    const { compararCorridas } = await import("@vf/core");
    const v2 = JSON.parse(readFileSync("data/corridas/2026-12-29-iape-austral-v2/corrida.json", "utf8"));
    const s = compararCorridas({ ...corrida, revisiones: { "III-01": { estado: "aprobado", nota: "" } } }, v2, base.requisitos.map((r) => r.id));
    const buf = await excelMatriz({ ...base, corrida: v2, revisiones: {}, seguimiento: s });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as never);
    const h = wb.getWorksheet("Seguimiento")!;
    expect(h.rowCount).toBe(1 + 168);
    const estados = h.getColumn(2).values.slice(2) as string[];
    expect(estados.filter((e) => e === "Resuelta")).toHaveLength(4);
    expect(estados.filter((e) => e === "Empeoró")).toHaveLength(1);
    const fila = h.getRows(2, 168)!.find((r) => String(r.getCell(1).value).startsWith("III-01 "))!;
    expect([fila.getCell(2).value, fila.getCell(3).value, fila.getCell(4).value]).toEqual(["Resuelta", "No", "Sí"]);
    const g = wb.getWorksheet("Seguimiento hallazgos")!;
    expect(g.getRow(2).values).toContain("cerrado");
    expect(wb.getWorksheet("Trazabilidad")!.getColumn(1).values).toContain("Seguimiento contra");
  });

  it("sin revisión anterior el Excel queda igual que antes", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await excelMatriz({ ...base, revisiones: {} })) as never);
    expect(wb.getWorksheet("Seguimiento")).toBeUndefined();
  });
});
