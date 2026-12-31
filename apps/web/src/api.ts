import type { Seguimiento } from "../../../packages/core/src/seguimiento";
import type { MapaNorma } from "../../../packages/core/src/cobertura";
export type { Seguimiento, MapaNorma };

export type Cumple = "Sí" | "Sí, con observaciones" | "No" | "No aplica";

export interface Requisito { id: string; seccion: string; familia: string; pagina: number; cita: string; resumen: string; revisar: string }
export interface Evidencia { id: string; documentoId: string; pagina: number; cita: string; verificada: boolean; metodo: string }
export interface Veredicto {
  requisitoId: string; cumple: Cumple; evidencias: Evidencia[]; observacion: string;
  busquedaAusencia: string | null; grupo: string; supuestos: string[];
}
export interface Incoherencia { id: string; tipo: string; descripcion: string; evidencias: { pagina: number; cita: string }[]; citasVerificadas: boolean }
export interface Revision { estado: "aprobado" | "rechazado" | "pendiente"; nota: string; fecha: string }
export interface Metricas {
  recall: number; precision: number; exactitudEvaluados: number; verdaderosPositivos: number;
  defectos: { id: string; tipo: string; requisitos: string[]; detectado: boolean; obtenido: string; esperado: string[] }[];
  controles: { requisito: string; correcto: boolean; obtenido: string; esperado: string[] }[];
  falsosPositivos: { tipo: string; ref: string; detalle: string }[];
  noEvaluados: { total: number; porVeredicto: Record<string, number> };
}
export type EstadoCorrida = "pendiente" | "ejecutando" | "lista" | "error";
export interface Corrida {
  id: string; fecha: string; ejecutor: string; dominio: string;
  estado: EstadoCorrida; progreso?: { hechas: number; total: number; fase: string }; error?: string;
  documento: { id: string; archivo: string; nombre?: string; sha256: string; paginas: number };
  grupos: string[]; conteo: Record<string, number>;
  consolidado: {
    veredictos: Veredicto[]; incoherencias: Incoherencia[];
    rechazados: { requisitoId: string; motivo: string }[]; faltantes: string[];
    citasFallidas: { requisitoId: string; pagina: number }[];
  };
  metricas: Metricas | null;
  requisitos: Requisito[];
  revisiones: Record<string, Revision>;
  marcoDocId: string | null;
  especialistas: { id: string; nombre: string }[];
}
export interface ResumenCorrida { id: string; fecha: string; dominio: string; estado: EstadoCorrida; documento: Corrida["documento"]; conteo: Record<string, number>; recall: number | null; precision: number | null; demo?: boolean }
export interface CandidataSeguimiento { id: string; fecha: string; documento: Corrida["documento"]; anterior: boolean }
export interface RespuestaSeguimiento { candidatas: CandidataSeguimiento[]; seguimiento: Seguimiento | null }
export interface DominioApi {
  id: string; nombre: string; sector: string; escala: string;
  especialistas: { id: string; nombre: string }[];
  marco: { tipo: string; referencia: string | null; version: string | null; docId: string | null };
  riesgos: { id: string; fuente: string }[];
  riesgosSector: { id: string; nombre: string; descripcion: string; fuente: string }[];
  cobertura: { cubiertos: string[]; sinMarco: string[] };
}
export interface Riesgo { id: string; grupo: string; nombre: string; descripcion: string; ejemplos: string }
export interface Resaltado { verificada: boolean; ancho: number; alto: number; cajas: { x: number; y: number; w: number; h: number }[] }

export interface Config { agentes: { disponible: boolean; modelos: { especialista: string; coherencia: string }; motivo?: string }; acceso: { protegido: boolean } }

export interface ResultadoImportacion {
  veredictos: number; conteo: Record<string, number>; citasFallidas: number; incoherencias: number; coherencia: boolean;
  rechazados: { requisitoId: string; motivo: string }[]; desconocidos: string[]; duplicados: string[];
}

export class ErrorApi extends Error { constructor(public status: number, msg: string) { super(msg); } }

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { credentials: "same-origin", ...init });
  if (!r.ok) {
    let msg = `${r.status} ${url}`;
    try { msg = (await r.json()).error ?? msg; } catch { /* sin cuerpo */ }
    throw new ErrorApi(r.status, msg);
  }
  return r.json() as Promise<T>;
}

/** Nombre visible del documento de una corrida. */
export const nombreDoc = (c: { documento: { archivo: string; nombre?: string } }) => (c.documento.nombre ?? c.documento.archivo.split(/[\\/]/).pop() ?? "").replace(/\.pdf$/i, "");

export const api = {
  corridas: () => json<ResumenCorrida[]>("/api/corridas"),
  corrida: (id: string) => json<Corrida>(`/api/corridas/${encodeURIComponent(id)}`),
  dominios: () => json<DominioApi[]>("/api/dominios"),
  taxonomia: () => json<Riesgo[]>("/api/taxonomia"),
  resaltado: (docId: string, pagina: number, cita: string) =>
    json<Resaltado>(`/api/documentos/${docId}/resaltado?pagina=${pagina}&cita=${encodeURIComponent(cita)}`),
  pdfUrl: (docId: string) => `/api/documentos/${docId}/pdf`,
  config: () => json<Config>("/api/config"),
  acceso: (token: string) => json<{ ok: boolean }>("/api/acceso", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) }),
  crearEncargo: (archivo: File, dominio: string) =>
    json<{ id: string }>(`/api/encargos?dominio=${encodeURIComponent(dominio)}&nombre=${encodeURIComponent(archivo.name)}`, { method: "POST", headers: { "content-type": "application/pdf" }, body: archivo }),
  ejecutar: (id: string) => json<{ estado: string }>(`/api/corridas/${encodeURIComponent(id)}/ejecutar`, { method: "POST" }),
  paquete: (id: string) => `/api/corridas/${encodeURIComponent(id)}/paquete`,
  importar: async (id: string, archivos: File[]) => {
    const lista = await Promise.all(archivos.map(async (f) => {
      let contenido: unknown;
      try { contenido = JSON.parse(await f.text()); } catch { throw new ErrorApi(400, `${f.name} no es JSON válido`); }
      return { nombre: f.name, contenido };
    }));
    return json<ResultadoImportacion>(`/api/corridas/${encodeURIComponent(id)}/importar`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ archivos: lista }),
    });
  },
  exportar: (id: string, que: "matriz.xlsx" | "informe.docx", contra?: string) => `/api/corridas/${encodeURIComponent(id)}/exportar/${que}${contra ? `?contra=${encodeURIComponent(contra)}` : ""}`,
  seguimiento: (id: string, contra?: string) =>
    json<RespuestaSeguimiento>(`/api/corridas/${encodeURIComponent(id)}/seguimiento${contra ? `?contra=${encodeURIComponent(contra)}` : ""}`),
  mapa: (id: string) => json<MapaNorma>(`/api/corridas/${encodeURIComponent(id)}/mapa`),
  revisar: (corrida: string, clave: string, estado: Revision["estado"], nota = "") =>
    json<Revision>(`/api/corridas/${encodeURIComponent(corrida)}/revisiones`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ clave, estado, nota }),
    }),
};

export const claseVeredicto = (c: string) => (c === "Sí" ? "si" : c === "Sí, con observaciones" ? "obs" : c === "No" ? "no" : "na");
export const ORDEN_VEREDICTOS: Cumple[] = ["No", "Sí, con observaciones", "Sí", "No aplica"];
