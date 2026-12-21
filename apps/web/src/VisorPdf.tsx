import { useEffect, useRef, useState } from "react";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from "pdfjs-dist";
import urlTrabajador from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { api, type Resaltado } from "./api";

GlobalWorkerOptions.workerSrc = urlTrabajador;
const cache = new Map<string, Promise<PDFDocumentProxy>>();
const abrir = (docId: string) => {
  if (!cache.has(docId)) cache.set(docId, getDocument({ url: api.pdfUrl(docId) }).promise);
  return cache.get(docId)!;
};

/**
 * Renderiza una página del PDF y resalta las citas. Las cajas vienen del backend
 * (verificador + coordenadas de pdf.js): si la cita no verifica, no se resalta nada y se avisa.
 */
export function VisorPdf({ docId, pagina, citas, tono = "doc", onPaginas }: {
  docId: string; pagina: number; citas: string[]; tono?: "doc" | "norma"; onPaginas?: (n: number) => void;
}) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const marco = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(1);
  const [resaltes, setResaltes] = useState<Resaltado[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    let tarea: { cancel: () => void } | null = null;
    setError(null);
    (async () => {
      try {
        const pdf = await abrir(docId);
        onPaginas?.(pdf.numPages);
        const pag = await pdf.getPage(Math.min(Math.max(1, pagina), pdf.numPages));
        const base = pag.getViewport({ scale: 1 });
        const ancho = Math.min((marco.current?.clientWidth ?? 800) - 32, 900);
        const s = Math.max(0.4, ancho / base.width);
        const vp = pag.getViewport({ scale: s * devicePixelRatio });
        const c = lienzo.current;
        if (!c || !vivo) return;
        c.width = vp.width; c.height = vp.height;
        c.style.width = `${vp.width / devicePixelRatio}px`; c.style.height = `${vp.height / devicePixelRatio}px`;
        const t = pag.render({ canvas: c, viewport: vp });
        tarea = t;
        await t.promise;
        if (vivo) setEscala(s);
      } catch (e) {
        if (vivo && !(e instanceof Error && e.name === "RenderingCancelledException")) setError("No se pudo abrir el documento.");
      }
    })();
    return () => { vivo = false; tarea?.cancel(); };
  }, [docId, pagina]);

  useEffect(() => {
    let vivo = true;
    Promise.all(citas.map((c) => api.resaltado(docId, pagina, c))).then((r) => vivo && setResaltes(r)).catch(() => vivo && setResaltes([]));
    return () => { vivo = false; };
  }, [docId, pagina, citas.join("\u0000")]);

  // Lleva la primera cita resaltada a la vista (la norma tiene páginas largas).
  useEffect(() => {
    const t = setTimeout(() => marco.current?.querySelector(".resalte")?.scrollIntoView({ block: "center", behavior: "smooth" }), 250);
    return () => clearTimeout(t);
  }, [resaltes, escala]);

  const fallidas = resaltes.filter((r) => !r.verificada).length;
  return (
    <div className="hoja-marco" ref={marco}>
      {error ? <div className="vacio">{error}</div> : (
        <div className="hoja">
          <canvas ref={lienzo} aria-label={`Página ${pagina}`} />
          {resaltes.flatMap((r, i) => r.cajas.map((b, j) => (
            <span key={`${i}-${j}`} className={`resalte ${tono === "norma" ? "norma" : ""}`}
              style={{ left: b.x * escala - 2, top: (r.alto - b.y - b.h) * escala - 2, width: b.w * escala + 4, height: b.h * escala + 4 }} />
          )))}
        </div>
      )}
      {fallidas > 0 && <p className="nota" style={{ color: "var(--al)" }}>{fallidas} cita(s) no verifican en esta página: no se resaltan.</p>}
    </div>
  );
}
