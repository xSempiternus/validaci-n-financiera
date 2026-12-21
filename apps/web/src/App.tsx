import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { api, claseVeredicto, ORDEN_VEREDICTOS, type Corrida, type DominioApi, type Requisito, type Riesgo, type Veredicto, type Revision } from "./api";
import { VisorPdf } from "./VisorPdf";

type Vista = "resumen" | "matriz" | "visor" | "hallazgos" | "agentes" | "dominios";
const VISTAS: { id: Vista; titulo: string; corto: string; ayuda: string; icono: ReactNode }[] = [
  { id: "resumen", corto: "Resumen", ayuda: "El estado del encargo de un vistazo: cuánto cumple, cuánto no y qué falta revisar.", titulo: "Resumen", icono: <svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg> },
  { id: "matriz", corto: "Matriz", ayuda: "Cada requisito de la norma con su veredicto y evidencia. Filtra y haz clic para ver el detalle.", titulo: "Matriz de cumplimiento", icono: <svg viewBox="0 0 24 24"><path d="M4 5h16M4 12h16M4 19h16M9 5v14"/></svg> },
  { id: "visor", corto: "Visor", ayuda: "La cita exacta resaltada en el documento y en la norma. Si una cita no verifica, no se resalta.", titulo: "Visor de evidencia", icono: <svg viewBox="0 0 24 24"><path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M10 12h5M10 16h5"/></svg> },
  { id: "hallazgos", corto: "Hallazgos", ayuda: "Tú decides: aprueba o rechaza cada hallazgo. Nada va al informe sin tu aprobación.", titulo: "Hallazgos", icono: <svg viewBox="0 0 24 24"><path d="M12 4l8.5 15h-17z"/><path d="M12 10v4M12 17v.01"/></svg> },
  { id: "agentes", corto: "Agentes", ayuda: "Qué hizo cada agente especialista y cómo se midió su calidad.", titulo: "Agentes y corrida", icono: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8.5" strokeDasharray="3 3"/></svg> },
  { id: "dominios", corto: "Dominios", ayuda: "Contra qué marco se revisa y qué riesgos quedan cubiertos o sin marco.", titulo: "Dominios y riesgos", icono: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5S9.5 6.1 12 3.5z"/></svg> },
];

const COLOR: Record<string, string> = { "Sí": "var(--done)", "Sí, con observaciones": "var(--warn)", No: "var(--danger)", "No aplica": "#9aa6b6" };
const pct = (x: number | null | undefined) => (x == null ? "—" : `${Math.round(100 * x)}%`);

function Marca() {
  const id = useId();
  return (
    <svg className="orbe" viewBox="0 0 40 40" aria-hidden="true">
      <defs><radialGradient id={id} cx="35%" cy="30%"><stop offset="0" stopColor="#e6fbff" /><stop offset=".45" stopColor="#5AD8F2" /><stop offset="1" stopColor="#9b7cf0" /></radialGradient></defs>
      <circle cx="20" cy="20" r="15" fill={`url(#${id})`} style={{ filter: "drop-shadow(0 0 8px rgba(90,216,242,.55))" }} />
      <ellipse cx="15.5" cy="19" rx="1.8" ry="2.6" fill="#07202a" /><ellipse cx="23.5" cy="19" rx="1.8" ry="2.6" fill="#07202a" />
    </svg>
  );
}

export function Veredict({ c }: { c: string }) {
  return <span className={`ver ${claseVeredicto(c)}`}><i />{c}</span>;
}

/** Estado de URL mínimo: #/vista?req=ID */
function leerHash(): { vista: Vista; req: string | null } {
  const [v, q] = location.hash.replace(/^#\/?/, "").split("?");
  const vista = (VISTAS.find((x) => x.id === v)?.id ?? "resumen") as Vista;
  return { vista, req: new URLSearchParams(q ?? "").get("req") };
}

export function App() {
  const [estado, setEstado] = useState(leerHash);
  const [corrida, setCorrida] = useState<Corrida | null>(null);
  const [dominios, setDominios] = useState<DominioApi[]>([]);
  const [taxonomia, setTaxonomia] = useState<Riesgo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [panelMovil, setPanelMovil] = useState(false);
  const [guia, setGuia] = useState<number | null>(() => (localStorage.getItem("valida.guia") ? null : 0));

  useEffect(() => {
    const f = () => setEstado(leerHash());
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  useEffect(() => {
    (async () => {
      try {
        const [lista, ds, tx] = await Promise.all([api.corridas(), api.dominios(), api.taxonomia()]);
        setDominios(ds); setTaxonomia(tx);
        if (lista[0]) setCorrida(await api.corrida(lista[0].id));
      } catch { setError("No hay conexión con la API. Inicia: pnpm --filter @vf/api dev"); }
    })();
  }, []);

  const ir = (vista: Vista, req?: string | null) => {
    location.hash = `/${vista}${req ? `?req=${encodeURIComponent(req)}` : ""}`;
    if (req) setPanelMovil(true);
  };
  const reqs = useMemo(() => new Map((corrida?.requisitos ?? []).map((r) => [r.id, r])), [corrida]);
  const vers = useMemo(() => new Map((corrida?.consolidado.veredictos ?? []).map((v) => [v.requisitoId, v])), [corrida]);
  const sel = estado.req ? reqs.get(estado.req) ?? null : null;

  const revisar = async (clave: string, e: Revision["estado"]) => {
    if (!corrida) return;
    const r = await api.revisar(corrida.id, clave, e);
    setCorrida({ ...corrida, revisiones: { ...corrida.revisiones, [clave]: r } });
  };

  const pendientes = corrida ? hallazgosDe(corrida).filter((h) => !corrida.revisiones[h.clave] || corrida.revisiones[h.clave]!.estado === "pendiente").length : 0;
  const vista = VISTAS.find((v) => v.id === estado.vista)!;
  const conPanel = estado.vista === "matriz" || estado.vista === "visor" || estado.vista === "resumen";

  const aprobados = corrida ? Object.values(corrida.revisiones).filter((r) => r.estado !== "pendiente").length : 0;
  const totalH = corrida ? hallazgosDe(corrida).length : 0;
  const cuenta = (id: Vista) => (id === "hallazgos" ? pendientes : id === "matriz" ? corrida?.requisitos.length ?? 0 : 0);

  return (
    <div className={`app ${conPanel ? "" : "sin-panel"} ${panelMovil ? "panel-movil" : ""}`}>
      <aside className="lado">
        <div className="marca"><b>VALIDA</b><span>Revisión experta de riesgo y cumplimiento</span></div>
        {corrida && (
          <div className="yo">
            <Marca />
            <div style={{ minWidth: 0, flex: 1 }}>
              <b title={corrida.documento.archivo}>{corrida.documento.archivo.split("/").pop()}</b>
              <small>{corrida.dominio} · {aprobados}/{totalH} revisados</small>
              <div className="barra-xp"><i style={{ width: `${totalH ? (100 * aprobados) / totalH : 0}%` }} /></div>
            </div>
          </div>
        )}
        <h3>Vistas</h3>
        <nav aria-label="Vistas">
          {VISTAS.map((v) => (
            <button key={v.id} className="item" data-vista={v.id} aria-current={estado.vista === v.id ? "page" : undefined}
              onClick={() => { setPanelMovil(false); ir(v.id, v.id === "visor" ? estado.req : null); }} aria-label={v.titulo}>
              {v.icono}<span className="txt">{v.corto}</span>
              {cuenta(v.id) > 0 && <span className={`cuenta ${v.id === "hallazgos" ? "warn" : ""}`}>{cuenta(v.id)}</span>}
            </button>
          ))}
          <button className="item" onClick={() => setGuia(0)} aria-label="Ver tutorial">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.3 2.4c-.6.3-.9.8-.9 1.4v.6M12 16.8v.01"/></svg><span className="txt">Cómo se usa</span>
          </button>
        </nav>
        <h3>Encargos</h3>
        {corrida && (
          <div className="encargo on"><i /><div><span>{corrida.documento.archivo.split("/").pop()?.replace(".pdf", "")}</span><small>{new Date(corrida.fecha).toLocaleDateString("es-CL")} · {corrida.dominio}</small></div></div>
        )}
        <button className="agregar" disabled title="Próximamente: subir un documento y elegir el marco">+ Nuevo encargo</button>
      </aside>

      <main className="centro">
        <header className="barra">
          <div>
            <h1>{vista.titulo}</h1>
            <div className="sub">{corrida ? <span>{vista.ayuda}</span> : <span>{error ?? "Cargando…"}</span>}</div>
          </div>
          {corrida && (
            <div className="estado">
              <span className="pil al"><i className="p" />{corrida.conteo["No"] ?? 0} incumplen</span>
              <span className="pil at"><i className="p" />{pendientes} por revisar</span>
              <span className="pil ac"><i className="p" />{corrida.consolidado.citasFallidas.length === 0 ? "100% citas verificadas" : `${corrida.consolidado.citasFallidas.length} citas fallidas`}</span>
              {estado.vista !== "hallazgos" && <button className="btn pri" onClick={() => ir("hallazgos")}>Revisar hallazgos</button>}
            </div>
          )}
        </header>
        <div className="cuerpo">
          {error && <div className="tarjeta vacio">{error}</div>}
          {corrida && estado.vista === "resumen" && <VistaResumen c={corrida} dominio={dominios.find((d) => d.id === corrida.dominio)} ir={ir} />}
          {corrida && estado.vista === "matriz" && <VistaMatriz c={corrida} sel={estado.req} ir={ir} />}
          {corrida && estado.vista === "visor" && <VistaVisor c={corrida} req={sel} v={sel ? vers.get(sel.id) : undefined} ir={ir} />}
          {corrida && estado.vista === "hallazgos" && <VistaHallazgos c={corrida} reqs={reqs} revisar={revisar} ir={ir} />}
          {corrida && estado.vista === "agentes" && <VistaAgentes c={corrida} />}
          {estado.vista === "dominios" && <VistaDominios dominios={dominios} taxonomia={taxonomia} />}
        </div>
      </main>

      {conPanel && (
        <aside className="panel" aria-label="Detalle">
          {sel && corrida ? <PanelRequisito c={corrida} r={sel} v={vers.get(sel.id)} ir={ir} cerrar={() => setPanelMovil(false)} />
            : <PanelAgentes c={corrida} />}
        </aside>
      )}
      {guia !== null && corrida && <Guia paso={guia} setPaso={setGuia} ir={ir} c={corrida} cerrar={() => { localStorage.setItem("valida.guia", "1"); setGuia(null); }} />}
    </div>
  );
}

/* ── Resumen ─────────────────────────────────────────────────────────────── */
function VistaResumen({ c, dominio, ir }: { c: Corrida; dominio?: DominioApi; ir: (v: Vista, r?: string | null) => void }) {
  const total = c.consolidado.veredictos.length;
  const familias = useMemo(() => {
    const m = new Map<string, Record<string, number>>();
    const fam = new Map(c.requisitos.map((r) => [r.id, r.familia]));
    for (const v of c.consolidado.veredictos) {
      const f = fam.get(v.requisitoId) ?? "?";
      const x = m.get(f) ?? {};
      x[v.cumple] = (x[v.cumple] ?? 0) + 1;
      m.set(f, x);
    }
    return [...m.entries()].sort();
  }, [c]);
  const m = c.metricas;
  return (
    <>
      <div className="rejilla r4">
        <div className="tarjeta"><div className="rot">Requisitos</div><div className="cifra">{total}<small>/{c.requisitos.length}</small></div><p className="nota">con veredicto y regla aplicada</p></div>
        <div className="tarjeta"><div className="rot">Incumplen</div><div className="cifra" style={{ color: "var(--al)" }}>{c.conteo["No"] ?? 0}</div><p className="nota">«No», con evidencia o búsqueda documentada</p></div>
        <div className="tarjeta"><div className="rot">Incoherencias</div><div className="cifra" style={{ color: "var(--at)" }}>{c.consolidado.incoherencias.length}</div><p className="nota">cifras del documento que no cuadran entre sí</p></div>
        <div className="tarjeta"><div className="rot">Calidad medida <span>fixture</span></div><div className="cifra">{pct(m?.recall)}</div><p className="nota">recall · precisión {pct(m?.precision)} contra defectos sembrados</p></div>
      </div>

      <div className="tarjeta" style={{ marginTop: 12 }}>
        <div className="rot">Distribución de veredictos</div>
        <div className="apilada" role="img" aria-label="Distribución de veredictos">
          {ORDEN_VEREDICTOS.map((k) => <i key={k} className={`c-${claseVeredicto(k)}`} style={{ width: `${(100 * (c.conteo[k] ?? 0)) / total}%` }} />)}
        </div>
        <div className="leyenda">{ORDEN_VEREDICTOS.map((k) => <span key={k}><i className={`k c-${claseVeredicto(k)}`} />{k} <b>{c.conteo[k] ?? 0}</b></span>)}</div>
        <p className="nota">El documento de prueba tiene 6 páginas y la norma 168 requisitos: la mayoría de los «No» son ausencias, cada una con su búsqueda documentada.</p>
      </div>

      <h2 className="sec-t">Por familia de especialista</h2>
      <div className="marco-tabla">
        <table className="tabla">
          <thead><tr><th>Familia</th>{ORDEN_VEREDICTOS.map((k) => <th key={k}>{k}</th>)}<th>Total</th></tr></thead>
          <tbody>{familias.map(([f, x]) => (
            <tr key={f} onClick={() => ir("matriz")}><td className="f">{f}</td>{ORDEN_VEREDICTOS.map((k) => <td key={k} className="mono">{x[k] ?? 0}</td>)}<td className="mono">{Object.values(x).reduce((a, b) => a + b, 0)}</td></tr>
          ))}</tbody>
        </table>
      </div>

      {dominio && <>
        <h2 className="sec-t">Riesgos que cubre el marco</h2>
        <div className="tarjeta">
          <div className="leyenda">
            {dominio.riesgos.map((r) => <span key={r.id}><i className="k" style={{ background: "var(--ac)" }} />{r.id} <b style={{ color: "var(--t3)", fontWeight: 400 }}>{r.fuente}</b></span>)}
          </div>
          <p className="nota" style={{ marginTop: 14 }}>Sin marco en este dominio: <b style={{ color: "var(--at)" }}>{dominio.cobertura.sinMarco.join(", ")}</b>. Para revisarlos hay que cargar otro marco de referencia.</p>
        </div>
      </>}
    </>
  );
}

/* ── Matriz ──────────────────────────────────────────────────────────────── */
function VistaMatriz({ c, sel, ir }: { c: Corrida; sel: string | null; ir: (v: Vista, r?: string | null) => void }) {
  const [filtro, setFiltro] = useState<string | null>(null);
  const [familia, setFamilia] = useState("");
  const [q, setQ] = useState("");
  const vers = new Map(c.consolidado.veredictos.map((v) => [v.requisitoId, v]));
  const familias = [...new Set(c.requisitos.map((r) => r.familia))].sort();
  const filas = c.requisitos.filter((r) => {
    const v = vers.get(r.id);
    if (filtro && v?.cumple !== filtro) return false;
    if (familia && r.familia !== familia) return false;
    if (q && !`${r.id} ${r.seccion} ${r.resumen} ${v?.observacion ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });
  return (
    <>
      <div className="filtros">
        <button className="chip" aria-pressed={filtro === null} onClick={() => setFiltro(null)}>Todos <b>{c.requisitos.length}</b></button>
        {ORDEN_VEREDICTOS.map((k) => (
          <button key={k} className="chip" style={{ ["--c" as string]: COLOR[k] }} aria-pressed={filtro === k} onClick={() => setFiltro(filtro === k ? null : k)}>
            <i className={`k c-${claseVeredicto(k)}`} />{k} <b>{c.conteo[k] ?? 0}</b>
          </button>
        ))}
        <select className="campo" value={familia} onChange={(e) => setFamilia(e.target.value)} aria-label="Familia">
          <option value="">Todas las familias</option>
          {familias.map((f) => <option key={f}>{f}</option>)}
        </select>
        <input className="campo" placeholder="Buscar requisito, sección u observación" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
      </div>
      <div className="marco-tabla">
        <table className="tabla matriz">
          <thead><tr><th>Sección CMF</th><th>Resumen</th><th className="ocultar-movil">Qué revisar</th><th>Cumple</th><th>Evidencia (página)</th><th className="ocultar-movil">Observaciones</th></tr></thead>
          <tbody>
            {filas.map((r) => {
              const v = vers.get(r.id);
              return (
                <tr key={r.id} aria-selected={sel === r.id} onClick={() => ir("matriz", r.id)} onDoubleClick={() => ir("visor", r.id)}>
                  <td><span className="mono">{r.id}</span><div style={{ color: "var(--t3)", fontSize: 12.5, marginTop: 2 }}>{r.seccion}</div></td>
                  <td className="f">{r.resumen}</td>
                  <td className="ocultar-movil">{r.revisar}</td>
                  <td>{v ? <Veredict c={v.cumple} /> : <span className="ev nada">sin veredicto</span>}</td>
                  <td><Evid v={v} /></td>
                  <td className="ocultar-movil" style={{ maxWidth: 380 }}>{v?.observacion}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filas.length === 0 && <div className="vacio">Ningún requisito con estos filtros.</div>}
      </div>
    </>
  );
}

function Evid({ v }: { v?: Veredicto }) {
  if (!v) return null;
  if (!v.evidencias.length) return <span className="ev nada">ausencia buscada</span>;
  const pags = [...new Set(v.evidencias.map((e) => e.pagina))].join(", ");
  const ok = v.evidencias.every((e) => e.verificada);
  return <span className={`ev ${ok ? "" : "mal"}`}>{ok ? "✓" : "✕"} p. {pags}</span>;
}

/* ── Visor ───────────────────────────────────────────────────────────────── */
function VistaVisor({ c, req, v, ir }: { c: Corrida; req: Requisito | null; v?: Veredicto; ir: (v: Vista, r?: string | null) => void }) {
  const [fuente, setFuente] = useState<"doc" | "norma">("doc");
  const conEvidencia = c.consolidado.veredictos.filter((x) => x.evidencias.length);
  const primera = v?.evidencias[0];
  const [pagina, setPagina] = useState(primera?.pagina ?? 1);
  const [total, setTotal] = useState(0);
  useEffect(() => { setPagina(fuente === "doc" ? (primera?.pagina ?? 1) : (req?.pagina ?? 1)); }, [req?.id, fuente]);

  if (!req) return (
    <div className="tarjeta">
      <p className="nota" style={{ marginTop: 0 }}>Elige un requisito con evidencia para ver la cita resaltada en su página:</p>
      <div className="filtros" style={{ marginTop: 14 }}>
        {conEvidencia.slice(0, 40).map((x) => <button key={x.requisitoId} className="chip" onClick={() => ir("visor", x.requisitoId)}><i className={`k c-${claseVeredicto(x.cumple)}`} />{x.requisitoId}</button>)}
      </div>
    </div>
  );
  const docId = fuente === "doc" ? c.documento.id : c.marcoDocId;
  const citas = fuente === "doc" ? (v?.evidencias.filter((e) => e.pagina === pagina).map((e) => e.cita) ?? []) : (pagina === req.pagina ? [req.cita] : []);
  return (
    <div className="visor">
      <div className="filtros" style={{ justifyContent: "space-between", marginBottom: 0 }}>
        <div className="pestanas" role="tablist">
          <button role="tab" aria-selected={fuente === "doc"} onClick={() => setFuente("doc")}>Documento revisado</button>
          <button role="tab" aria-selected={fuente === "norma"} onClick={() => setFuente("norma")} disabled={!c.marcoDocId}>Norma</button>
        </div>
        <div className="pag-ctl">
          <button onClick={() => setPagina((p) => p - 1)} disabled={pagina <= 1} aria-label="Página anterior">‹</button>
          <span>p. {pagina}{total ? ` / ${total}` : ""}</span>
          <button onClick={() => setPagina((p) => p + 1)} disabled={!!total && pagina >= total} aria-label="Página siguiente">›</button>
        </div>
      </div>
      {docId && <VisorPdf docId={docId} pagina={pagina} citas={citas} tono={fuente} onPaginas={setTotal} />}
      {fuente === "doc" && v && !v.evidencias.length && <p className="nota">Este veredicto no tiene evidencia en el documento: es una ausencia. Búsqueda: {v.busquedaAusencia}</p>}
    </div>
  );
}

/* ── Panel derecho ───────────────────────────────────────────────────────── */
function PanelRequisito({ c, r, v, ir, cerrar }: { c: Corrida; r: Requisito; v?: Veredicto; ir: (v: Vista, r?: string | null) => void; cerrar: () => void }) {
  const tono = v ? ({ No: "estado-c danger", "Sí, con observaciones": "estado-c warn", "Sí": "estado-c done" } as Record<string, string>)[v.cumple] ?? "" : "";
  return (
    <>
      <div className="panel-cab">
        <div><h2>{r.id}</h2><p>{r.seccion}</p></div>
        <button className="chip cerrar-movil" onClick={cerrar}>Cerrar</button>
      </div>
      <div className="panel-cuerpo">
        <div className={`ins ${tono}`}>
          <div className="q">{v ? <Veredict c={v.cumple} /> : "Sin veredicto"}</div>
          <p>{v?.observacion}</p>
          {v?.evidencias.map((e) => (
            <blockquote key={e.id}>«{e.cita}»
              <button onClick={() => ir("visor", r.id)}>{e.verificada ? "✓ verificada" : "✕ no verifica"} · {e.metodo} · p. {e.pagina} →</button>
            </blockquote>
          ))}
          {v?.busquedaAusencia && <p style={{ marginTop: 10 }}><b>Búsqueda:</b> {v.busquedaAusencia}</p>}
          <div className="conf"><span>Especialista</span><b>grupo {v?.grupo} · {r.familia}</b></div>
        </div>
        <div className="ins estado-c violet">
          <div className="q">Qué exige la norma</div>
          <p>{r.resumen}</p>
          <blockquote className="norma">«{r.cita}»<button onClick={() => ir("visor", r.id)}>norma · p. {r.pagina}</button></blockquote>
          <p style={{ marginTop: 10 }}><b>Qué revisar:</b> {r.revisar}</p>
        </div>
        {!!v?.supuestos.length && (
          <div className="ins estado-c warn"><div className="q">Supuestos del especialista</div>{v.supuestos.map((s, i) => <p key={i}>{s}</p>)}</div>
        )}
      </div>
    </>
  );
}

function PanelAgentes({ c }: { c: Corrida | null }) {
  return (
    <>
      <div className="panel-cab"><div><h2>Agentes</h2><p>Cada veredicto pasa por el verificador de citas antes de mostrarse.</p></div></div>
      <div className="panel-cuerpo">{c ? <ListaAgentes c={c} /> : <div className="vacio">Sin corrida.</div>}</div>
    </>
  );
}

const GRUPOS: Record<string, { nombre: string; modelo: string; familias: string }> = {
  A: { nombre: "Gobernanza", modelo: "opus", familias: "gobernanza" },
  B: { nombre: "IAPE y datos", modelo: "opus", familias: "iape-pac · datos" },
  C: { nombre: "Tensión y metodología", modelo: "opus", familias: "tension · metodologia" },
  D: { nombre: "Mercado (RMLB)", modelo: "opus", familias: "mercado" },
};
function ListaAgentes({ c }: { c: Corrida }) {
  const por = (g: string) => c.consolidado.veredictos.filter((v) => v.grupo === g);
  return (
    <div className="agentes">
      {Object.entries(GRUPOS).map(([g, a]) => {
        const vs = por(g);
        const citas = vs.flatMap((v) => v.evidencias);
        return (
          <div className="agente estado-c done" key={g}>
            <span className="av">{g}</span>
            <div><b>{a.nombre}</b><span>{vs.length} requisitos · {citas.filter((e) => e.verificada).length}/{citas.length} citas verificadas · {a.familias}</span></div>
            <span className="mod">listo · {a.modelo}</span>
          </div>
        );
      })}
      <div className="agente estado-c done">
        <span className="av son">C</span>
        <div><b>Coherencia interna</b><span>{c.consolidado.incoherencias.length} incoherencias · {c.consolidado.incoherencias.filter((i) => i.citasVerificadas).length} con citas verificadas</span></div>
        <span className="mod">listo · sonnet</span>
      </div>
      <div className="agente estado-c done">
        <span className="av cod">✓</span>
        <div><b>Verificador de citas</b><span>código determinista · {c.consolidado.citasFallidas.length} fallidas · {c.consolidado.rechazados.length} veredictos rechazados</span></div>
        <span className="mod">listo · código</span>
      </div>
    </div>
  );
}

/* ── Hallazgos (humano en el loop) ───────────────────────────────────────── */
interface Borrador { clave: string; tipo: "incumplimiento" | "observacion" | "coherencia"; titulo: string; texto: string; requisitos: string[]; evidencias: { pagina: number; cita: string; verificada: boolean }[] }

/** Borradores: solo veredictos «No»/«Sí, con obs.» con evidencia verificada e incoherencias con citas verificadas. */
function hallazgosDe(c: Corrida): Borrador[] {
  const h: Borrador[] = [];
  for (const v of c.consolidado.veredictos) {
    const ev = v.evidencias.filter((e) => e.verificada);
    if (!ev.length || (v.cumple !== "No" && v.cumple !== "Sí, con observaciones")) continue;
    h.push({ clave: v.requisitoId, tipo: v.cumple === "No" ? "incumplimiento" : "observacion", titulo: v.requisitoId, texto: v.observacion, requisitos: [v.requisitoId], evidencias: ev });
  }
  for (const i of c.consolidado.incoherencias.filter((x) => x.citasVerificadas))
    h.push({ clave: `coh:${i.id}`, tipo: "coherencia", titulo: `Coherencia ${i.id}`, texto: i.descripcion, requisitos: [], evidencias: i.evidencias.map((e) => ({ ...e, verificada: true })) });
  return h;
}

function VistaHallazgos({ c, reqs, revisar, ir }: { c: Corrida; reqs: Map<string, Requisito>; revisar: (k: string, e: Revision["estado"]) => void; ir: (v: Vista, r?: string | null) => void }) {
  const todos = hallazgosDe(c);
  const [tipo, setTipo] = useState<string | null>("incumplimiento");
  const brechas = c.consolidado.veredictos.filter((v) => v.cumple === "No" && !v.evidencias.length).length;
  const lista = todos.filter((h) => !tipo || h.tipo === tipo);
  const n = (t: string) => todos.filter((h) => h.tipo === t).length;
  return (
    <>
      <div className="filtros">
        <button className="chip" aria-pressed={tipo === "incumplimiento"} onClick={() => setTipo("incumplimiento")}><i className="k c-no" />Incumplimientos <b>{n("incumplimiento")}</b></button>
        <button className="chip" aria-pressed={tipo === "coherencia"} onClick={() => setTipo("coherencia")}><i className="k c-obs" />Coherencia <b>{n("coherencia")}</b></button>
        <button className="chip" aria-pressed={tipo === "observacion"} onClick={() => setTipo("observacion")}><i className="k c-obs" />Observaciones <b>{n("observacion")}</b></button>
        <button className="chip" aria-pressed={tipo === null} onClick={() => setTipo(null)}>Todos <b>{todos.length}</b></button>
      </div>
      <p className="nota" style={{ marginBottom: 14 }}>
        Borradores generados de veredictos con evidencia verificada. Severidad: <b style={{ color: "var(--at)" }}>pendiente</b> hasta cargar tu escala.
        Además hay {brechas} ausencias documentadas en la matriz (requisitos que el documento no aborda).
      </p>
      <div className="rejilla r2">
        {lista.map((h) => {
          const rev = c.revisiones[h.clave];
          const r = h.requisitos[0] ? reqs.get(h.requisitos[0]) : undefined;
          return (
            <div key={h.clave} className={`ins estado-c ${rev?.estado === "aprobado" ? "done" : rev?.estado === "rechazado" ? "" : h.tipo === "incumplimiento" ? "danger" : "warn"}`}>
              <div className="q" style={{ justifyContent: "space-between" }}>
                <span>{h.titulo}{r && <span style={{ color: "var(--t3)", fontWeight: 400 }}> · {r.familia}</span>}</span>
                <span className="mono" style={{ font: "500 12px var(--pm)", color: "var(--t3)" }}>severidad: pendiente</span>
              </div>
              {r && <p><b>{r.resumen}</b></p>}
              <p style={{ marginTop: 6 }}>{h.texto}</p>
              {h.evidencias.map((e, i) => (
                <blockquote key={i}>«{e.cita}»{r ? <button onClick={() => ir("visor", r.id)}>✓ p. {e.pagina} →</button> : <button disabled>✓ p. {e.pagina}</button>}</blockquote>
              ))}
              <div className="acc">
                <button aria-pressed={rev?.estado === "aprobado"} onClick={() => revisar(h.clave, rev?.estado === "aprobado" ? "pendiente" : "aprobado")}>Aprobar</button>
                <button className="rej" aria-pressed={rev?.estado === "rechazado"} onClick={() => revisar(h.clave, rev?.estado === "rechazado" ? "pendiente" : "rechazado")}>Rechazar</button>
              </div>
              {rev && rev.estado !== "pendiente" && <div className="conf"><span>{rev.estado}</span><b>{new Date(rev.fecha).toLocaleString("es-CL")}</b></div>}
            </div>
          );
        })}
      </div>
    </>
  );
}

/* ── Agentes y corrida ───────────────────────────────────────────────────── */
function VistaAgentes({ c }: { c: Corrida }) {
  const m = c.metricas;
  return (
    <>
      <div className="rejilla r2">
        <div className="tarjeta"><div className="rot">Equipo de la corrida</div><ListaAgentes c={c} /></div>
        <div className="tarjeta">
          <div className="rot">Medición contra la verdad <span>{c.id}</span></div>
          {m ? <>
            <div className="rejilla r2" style={{ marginTop: 6 }}>
              <div><div className="cifra">{pct(m.recall)}</div><p className="nota">recall · {m.verdaderosPositivos} de {m.defectos.length} defectos</p></div>
              <div><div className="cifra">{pct(m.precision)}</div><p className="nota">precisión · {m.falsosPositivos.length} falsos positivos</p></div>
            </div>
            <p className="nota" style={{ marginTop: 16 }}>Los especialistas trabajaron sin acceso a la verdad de terreno. Limitación: el fixture lo diseñó el mismo orquestador; una medición independiente exige un documento sembrado por otra persona.</p>
          </> : <p className="nota">Corrida sin verdad de terreno (documento real): no hay medición.</p>}
        </div>
      </div>
      {m && <>
        <h2 className="sec-t">Defectos sembrados</h2>
        <div className="marco-tabla"><table className="tabla">
          <thead><tr><th>Defecto</th><th>Tipo</th><th>Requisitos</th><th>Esperado</th><th>Obtenido</th><th>Detectado</th></tr></thead>
          <tbody>{m.defectos.map((d) => (
            <tr key={d.id}><td className="mono">{d.id}</td><td>{d.tipo}</td><td className="mono">{d.requisitos.join(", ") || "coherencia"}</td><td>{d.esperado.join(" o ")}</td><td className="f">{d.obtenido}</td>
              <td>{d.detectado ? <span className="ver si"><i />sí</span> : <span className="ver no"><i />no</span>}</td></tr>
          ))}</tbody>
        </table></div>
      </>}
    </>
  );
}

/* ── Dominios y riesgos ──────────────────────────────────────────────────── */
const SECTORES = [
  ["Banco", "IAPE, provisiones, stress test", "Norma del regulador bancario"],
  ["Caja de compensación", "Crédito social, liquidez, solvencia", "Normativa de seguridad social + políticas internas"],
  ["Hospital / clínica", "Plan financiero, riesgos, continuidad", "Normativa sanitaria y de acreditación"],
  ["Software", "Seguridad, privacidad, continuidad", "Estándar o política adoptada"],
  ["Startup / proyecto", "Plan de negocio, modelo financiero", "Criterios del inversionista o fondo"],
];
function VistaDominios({ dominios, taxonomia }: { dominios: DominioApi[]; taxonomia: Riesgo[] }) {
  const cubre = (id: string) => dominios.filter((d) => d.riesgos.some((r) => r.id === id)).map((d) => d.id);
  return (
    <>
      <div className="rejilla r2">
        {dominios.map((d) => (
          <div className="tarjeta" key={d.id}>
            <div className="rot">{d.sector} <span>escala {d.escala}</span></div>
            <p style={{ font: "600 18px var(--sg)", letterSpacing: "-.02em" }}>{d.nombre}</p>
            <p className="nota">{d.especialistas.length} especialistas · {d.riesgos.length} riesgos con marco · {d.cobertura.sinMarco.length} sin marco</p>
          </div>
        ))}
        <div className="tarjeta" style={{ borderStyle: "dashed" }}>
          <div className="rot">Nuevo dominio</div>
          <p className="nota" style={{ marginTop: 0 }}>Cualquier organización: se agrega un marco (norma, política o criterios) en <span className="mono">dominios/&lt;id&gt;/</span>. El núcleo no cambia.</p>
        </div>
      </div>
      <h2 className="sec-t">Taxonomía de riesgos (cualquier organización)</h2>
      <div className="marco-tabla"><table className="tabla">
        <thead><tr><th>Riesgo</th><th>Grupo</th><th className="ocultar-movil">Qué es</th><th>Cómo se ve fuera de la banca</th><th>Marco cargado</th></tr></thead>
        <tbody>{taxonomia.map((r) => {
          const ds = cubre(r.id);
          return <tr key={r.id}><td className="f">{r.nombre}</td><td>{r.grupo}</td><td className="ocultar-movil">{r.descripcion}</td><td>{r.ejemplos}</td>
            <td>{ds.length ? <span className="ev">✓ {ds.join(", ")}</span> : <span className="ev nada">sin marco</span>}</td></tr>;
        })}</tbody>
      </table></div>
      <h2 className="sec-t">Sectores</h2>
      <div className="marco-tabla"><table className="tabla">
        <thead><tr><th>Organización</th><th>Qué se revisa</th><th>Marco (lo entrega el usuario)</th></tr></thead>
        <tbody>{SECTORES.map(([a, b, x]) => <tr key={a}><td className="f">{a}</td><td>{b}</td><td>{x}</td></tr>)}</tbody>
      </table></div>
    </>
  );
}

/* ── Tutorial de bienvenida ──────────────────────────────────────────────── */
const PASOS: { vista?: Vista; req?: string; titulo: string; texto: ReactNode }[] = [
  {
    titulo: "Tu revisor experto, en minutos",
    texto: <>
      <p>VALIDA hace el trabajo de un experto en riesgo: toma un documento (metodología, IAPE, política, plan de negocio), lo contrasta <b>requisito por requisito</b> contra la norma o marco que corresponda y te entrega la matriz, la evidencia y los hallazgos.</p>
      <div className="flujo">
        <span><b>1</b>Documento + marco</span><span><b>2</b>Agentes especialistas</span><span><b>3</b>Tú apruebas</span><span><b>4</b>Excel y Word</span>
      </div>
      <p>Dos reglas que no se negocian: <b>toda conclusión lleva una cita textual verificada por código</b>, y <b>nada llega al informe sin tu aprobación</b>.</p>
    </>,
  },
  { vista: "resumen", titulo: "1 · Resumen", texto: <p>Parte aquí. Ves cuántos requisitos cumplen, cuántos no y cuántas cifras del documento no cuadran entre sí. En el encargo de ejemplo (un banco ficticio) la mayoría de los «No» son ausencias: el documento tiene 6 páginas y la norma 168 requisitos.</p> },
  { vista: "matriz", req: "II.3-02", titulo: "2 · Matriz de cumplimiento", texto: <p>Una fila por requisito, con las columnas del entregable: sección, resumen, qué revisar, <b>cumple</b>, evidencia y observaciones. Rojo = No · amarillo = Sí con observaciones · verde = Sí · gris = No aplica. Filtra por veredicto o familia; <b>clic</b> abre el detalle a la derecha y <b>doble clic</b> el visor.</p> },
  { vista: "visor", req: "A1-17", titulo: "3 · Visor de evidencia", texto: <p>La cita aparece <b>resaltada en su página</b>. En la pestaña <b>Norma</b> ves qué exige la regulación, también resaltado. Si una cita no existiera textualmente en esa página, el sistema rechaza el veredicto y no resalta nada: así no hay conclusiones inventadas.</p> },
  { vista: "hallazgos", titulo: "4 · Hallazgos: tú decides", texto: <p>Los agentes proponen; tú apruebas o rechazas cada hallazgo y queda registrado con fecha. La <b>severidad</b> se asigna solo con <b>tu escala</b>: mientras no la cargues, dice «pendiente». El informe solo se genera con hallazgos aprobados.</p> },
  { vista: "agentes", titulo: "5 · Agentes", texto: <p>Cada familia de requisitos la revisa un especialista distinto (gobernanza, capital, tensión, mercado) y otro agente revisa que las cifras del documento cuadren entre sí. Aquí ves qué hizo cada uno y, en los casos de prueba, contra cuántos errores sembrados se midió.</p> },
  {
    vista: "dominios", titulo: "6 · Cualquier organización", texto: <>
      <p>Banco, caja de compensación, hospital, empresa de software o startup: cambia solo el <b>marco</b> contra el que se revisa (una norma, una política interna o los criterios de un inversionista). Los riesgos que ese marco no cubre se muestran como «sin marco», a la vista.</p>
      <p style={{ marginTop: 8 }}>Para un encargo nuevo: elige el marco, sube el documento, corre los agentes, revisa y exporta.</p>
    </>,
  },
];

function Guia({ paso, setPaso, ir, cerrar }: { paso: number; setPaso: (n: number) => void; ir: (v: Vista, r?: string | null) => void; cerrar: () => void; c: Corrida }) {
  const p = PASOS[paso]!;
  useEffect(() => { if (p.vista) ir(p.vista, p.req ?? null); }, [paso]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") cerrar();
      if (e.key === "ArrowRight" && paso < PASOS.length - 1) setPaso(paso + 1);
      if (e.key === "ArrowLeft" && paso > 0) setPaso(paso - 1);
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [paso]);
  const ultimo = paso === PASOS.length - 1;
  return (
    <div className={`guia ${paso === 0 ? "centrada" : ""}`} role="dialog" aria-modal={paso === 0} aria-labelledby="guia-t">
      <div className="guia-card">
        {paso === 0 && <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}><Marca /></div>}
        <span className="guia-paso">{paso === 0 ? "Bienvenida" : `Paso ${paso} de ${PASOS.length - 1}`}</span>
        <h2 id="guia-t">{p.titulo}</h2>
        <div className="guia-texto">{p.texto}</div>
        <div className="guia-pie">
          <div className="puntos" aria-hidden="true">{PASOS.map((_, i) => <i key={i} className={i === paso ? "on" : i < paso ? "pasado" : ""} />)}</div>
          <div style={{ display: "flex", gap: 8 }}>
            {paso === 0 ? <button className="btn" onClick={cerrar}>Saltar</button> : <button className="btn" onClick={() => setPaso(paso - 1)}>Atrás</button>}
            <button className="btn pri" onClick={() => (ultimo ? cerrar() : setPaso(paso + 1))} autoFocus>{paso === 0 ? "Empezar recorrido" : ultimo ? "Listo" : "Siguiente"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
