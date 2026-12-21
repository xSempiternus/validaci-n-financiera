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
export interface Corrida {
  id: string; fecha: string; ejecutor: string; dominio: string;
  documento: { id: string; archivo: string; sha256: string; paginas: number };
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
export interface ResumenCorrida { id: string; fecha: string; dominio: string; documento: Corrida["documento"]; conteo: Record<string, number>; recall: number | null; precision: number | null }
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

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json() as Promise<T>;
}

export const api = {
  corridas: () => json<ResumenCorrida[]>("/api/corridas"),
  corrida: (id: string) => json<Corrida>(`/api/corridas/${encodeURIComponent(id)}`),
  dominios: () => json<DominioApi[]>("/api/dominios"),
  taxonomia: () => json<Riesgo[]>("/api/taxonomia"),
  resaltado: (docId: string, pagina: number, cita: string) =>
    json<Resaltado>(`/api/documentos/${docId}/resaltado?pagina=${pagina}&cita=${encodeURIComponent(cita)}`),
  pdfUrl: (docId: string) => `/api/documentos/${docId}/pdf`,
  revisar: (corrida: string, clave: string, estado: Revision["estado"], nota = "") =>
    json<Revision>(`/api/corridas/${encodeURIComponent(corrida)}/revisiones`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ clave, estado, nota }),
    }),
};

export const claseVeredicto = (c: string) => (c === "Sí" ? "si" : c === "Sí, con observaciones" ? "obs" : c === "No" ? "no" : "na");
export const ORDEN_VEREDICTOS: Cumple[] = ["No", "Sí, con observaciones", "Sí", "No aplica"];
