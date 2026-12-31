import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { api, claseVeredicto, nombreDoc, ErrorApi, ORDEN_VEREDICTOS, type Config, type ResumenCorrida, type Corrida, type DominioApi, type Requisito, type Riesgo, type Veredicto, type Revision, type ResultadoImportacion, type RespuestaSeguimiento, type MapaNorma } from "./api";
import { VisorPdf } from "./VisorPdf";
import { borradoresHallazgos } from "../../../packages/core/src/hallazgos";
import { NOMBRE_ESTADO, DESCRIPCION_ESTADO, type EstadoSeguimiento } from "../../../packages/core/src/seguimiento";
import { CLASES_MAPA, type ClaseMapa, type FilaMapa } from "../../../packages/core/src/cobertura";

type Vista = "resumen" | "matriz" | "mapa" | "visor" | "hallazgos" | "seguimiento" | "agentes" | "dominios";
const VISTAS: { id: Vista; titulo: string; corto: string; ayuda: string; icono: ReactNode }[] = [
  { id: "resumen", corto: "Resumen", ayuda: "El estado del encargo de un vistazo: cuánto cumple, cuánto no y qué falta revisar.", titulo: "Resumen", icono: <svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg> },
  { id: "matriz", corto: "Matriz", ayuda: "Cada requisito de la norma con su veredicto y evidencia. Filtra y haz clic para ver el detalle.", titulo: "Matriz de cumplimiento", icono: <svg viewBox="0 0 24 24"><path d="M4 5h16M4 12h16M4 19h16M9 5v14"/></svg> },
  { id: "mapa", corto: "Mapa", ayuda: "Los veredictos por sección de la norma: dónde se concentran los incumplimientos. Toca una sección para ver sus requisitos.", titulo: "Mapa de la norma", icono: <svg viewBox="0 0 24 24"><rect x="3.5" y="4" width="17" height="3.5" rx="1.2"/><rect x="3.5" y="10.25" width="11" height="3.5" rx="1.2"/><rect x="3.5" y="16.5" width="14" height="3.5" rx="1.2"/></svg> },
  { id: "visor", corto: "Visor", ayuda: "La cita exacta resaltada en el documento y en la norma. Si una cita no verifica, no se resalta.", titulo: "Visor de evidencia", icono: <svg viewBox="0 0 24 24"><path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M10 12h5M10 16h5"/></svg> },
  { id: "hallazgos", corto: "Hallazgos", ayuda: "Tú decides: aprueba o rechaza cada hallazgo. Nada va al informe sin tu aprobación.", titulo: "Hallazgos", icono: <svg viewBox="0 0 24 24"><path d="M12 4l8.5 15h-17z"/><path d="M12 10v4M12 17v.01"/></svg> },
  { id: "seguimiento", corto: "Seguimiento", ayuda: "Qué pasó con las observaciones de la revisión anterior del mismo marco: resueltas, abiertas, peores o nuevas.", titulo: "Seguimiento", icono: <svg viewBox="0 0 24 24"><path d="M4.5 11a7.5 7.5 0 0 1 13-4.6L19.5 8.5M19.5 4v4.5H15"/><path d="M19.5 13a7.5 7.5 0 0 1-13 4.6L4.5 15.5M4.5 20v-4.5H9"/></svg> },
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

/** Estado de URL mínimo: #/vista?req=ID&sec=SECCIÓN (sec filtra la matriz por sección del marco). */
function leerHash(): { vista: Vista; req: string | null; sec: string | null } {
  const [v, q] = location.hash.replace(/^#\/?/, "").split("?");
  const vista = (VISTAS.find((x) => x.id === v)?.id ?? "resumen") as Vista;
  const p = new URLSearchParams(q ?? "");
  return { vista, req: p.get("req"), sec: p.get("sec") };
}

type Ir = (v: Vista, r?: string | null, sec?: string | null) => void;

export function App() {
  const [estado, setEstado] = useState(leerHash);
  const [corrida, setCorrida] = useState<Corrida | null>(null);
  const [dominios, setDominios] = useState<DominioApi[]>([]);
  const [taxonomia, setTaxonomia] = useState<Riesgo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [panelMovil, setPanelMovil] = useState(false);
  const [guia, setGuia] = useState<number | null>(() => (localStorage.getItem("valida.guia") ? null : 0));
  const [lista, setLista] = useState<ResumenCorrida[]>([]);
  const [config, setConfig] = useState<Config | null>(null);
  const [pideAcceso, setPideAcceso] = useState(false);
  const [nuevo, setNuevo] = useState(false);

  useEffect(() => {
    const f = () => setEstado(leerHash());
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  const abrir = async (id: string) => {
    localStorage.setItem("valida.encargo", id);
    setCorrida(await api.corrida(id));
  };
  const cargar = async (preferido?: string) => {
    try {
      const [ls, ds, tx, cf] = await Promise.all([api.corridas(), api.dominios(), api.taxonomia(), api.config()]);
      setLista(ls); setDominios(ds); setTaxonomia(tx); setConfig(cf); setPideAcceso(false); setError(null);
      const id = preferido ?? localStorage.getItem("valida.encargo");
      const elegido = ls.find((c) => c.id === id) ?? ls[0];
      if (elegido) await abrir(elegido.id);
    } catch (e) {
      if (e instanceof ErrorApi && e.status === 401) setPideAcceso(true);
      else setError("No hay conexión con el motor de VALIDA. En desarrollo: pnpm app");
    }
  };
  useEffect(() => { void cargar(); }, []);
  // Mientras los agentes trabajan, refresca el progreso.
  useEffect(() => {
    if (corrida?.estado !== "ejecutando") return;
    const t = setInterval(async () => {
      const c = await api.corrida(corrida.id);
      setCorrida(c);
      if (c.estado !== "ejecutando") setLista(await api.corridas());
    }, 2000);
    return () => clearInterval(t);
  }, [corrida?.id, corrida?.estado]);

  const ir: Ir = (vista, req, sec) => {
    const q = new URLSearchParams();
    if (req) q.set("req", req);
    if (sec) q.set("sec", sec);
    location.hash = `/${vista}${q.size ? `?${q}` : ""}`;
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
  const conPanel = corrida?.estado === "lista" && (estado.vista === "matriz" || estado.vista === "visor" || estado.vista === "resumen");

  const aprobados = corrida ? Object.values(corrida.revisiones).filter((r) => r.estado !== "pendiente").length : 0;
  const totalH = corrida ? hallazgosDe(corrida).length : 0;
  const aprobadosH = corrida ? hallazgosDe(corrida).filter((h) => corrida.revisiones[h.clave]?.estado === "aprobado").length : 0;
  const cuenta = (id: Vista) => (id === "hallazgos" ? pendientes : id === "matriz" ? corrida?.requisitos.length ?? 0 : 0);

  return (
    <div className={`app ${conPanel ? "" : "sin-panel"} ${panelMovil ? "panel-movil" : ""}`}>
      <aside className="lado">
        <div className="marca"><b>VALIDA</b><span>Revisión experta de riesgo y cumplimiento</span></div>
        {corrida && (
          <div className="yo">
            <Marca />
            <div style={{ minWidth: 0, flex: 1 }}>
              <b title={nombreDoc(corrida)}>{nombreDoc(corrida)}</b>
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
        <div className="encargos">
          {lista.map((e) => (
            <button key={e.id} className={`encargo ${e.id === corrida?.id ? "on" : ""} e-${e.estado}`} onClick={() => void abrir(e.id)}>
              <i /><div><span>{nombreDoc(e)}</span><small>{new Date(e.fecha).toLocaleDateString("es-CL")} · {e.estado === "lista" ? e.dominio : ESTADOS[e.estado]}{e.demo ?? e.recall != null ? " · demo" : ""}</small></div>
            </button>
          ))}
        </div>
        <button className="agregar" onClick={() => setNuevo(true)}>+ Nuevo encargo</button>
      </aside>

      <main className="centro">
        <header className="barra">
          <div className="encargo-movil">
            <select aria-label="Encargo" value={corrida?.id ?? ""} onChange={(e) => void abrir(e.target.value)}>
              {lista.map((e) => <option key={e.id} value={e.id}>{nombreDoc(e)} · {e.estado === "lista" ? new Date(e.fecha).toLocaleDateString("es-CL") : ESTADOS[e.estado]}{e.demo ?? e.recall != null ? " · demo" : ""}</option>)}
            </select>
            <button className="btn" onClick={() => setNuevo(true)} aria-label="Nuevo encargo">+</button>
          </div>
          <div>
            <h1>{vista.titulo}</h1>
            <div className="sub">{corrida ? <span>{vista.ayuda}</span> : <span>{error ?? "Cargando…"}</span>}</div>
          </div>
          {corrida && corrida.estado === "lista" && (
            <div className="estado">
              <span className="pil al"><i className="p" />{corrida.conteo["No"] ?? 0} incumplen</span>
              <span className="pil at"><i className="p" />{pendientes} por revisar</span>
              <span className="pil ac"><i className="p" />{corrida.consolidado.citasFallidas.length === 0 ? "100% citas verificadas" : `${corrida.consolidado.citasFallidas.length} citas fallidas`}</span>
              <a className="btn" href={api.exportar(corrida.id, "matriz.xlsx")} download title="Matriz de cumplimiento: Sección | Resumen | Qué revisar | Cumple | Evidencia | Observaciones">Excel</a>
              {aprobadosH > 0 && pendientes === 0
                ? <a className="btn" href={api.exportar(corrida.id, "informe.docx")} download title="Informe con los hallazgos aprobados">Informe Word</a>
                : <button className="btn" disabled title={pendientes ? `Faltan ${pendientes} hallazgos por decidir: nada va al informe sin tu revisión` : "Aprueba al menos un hallazgo"}>Informe Word</button>}
              {estado.vista !== "hallazgos" && <button className="btn pri" onClick={() => ir("hallazgos")}>Revisar hallazgos</button>}
            </div>
          )}
        </header>
        <div className="cuerpo">
          {error && <div className="tarjeta vacio">{error}</div>}
          {!error && !corrida && lista.length === 0 && config && <div className="tarjeta vacio">Aún no hay encargos. <button className="btn pri" onClick={() => setNuevo(true)}>+ Nuevo encargo</button></div>}
          {corrida && corrida.estado !== "lista" && estado.vista !== "dominios" && <VistaPendiente c={corrida} config={config} ejecutar={async () => { await api.ejecutar(corrida.id); setCorrida(await api.corrida(corrida.id)); }}
            importar={async (fs) => { const r = await api.importar(corrida.id, fs); await cargar(corrida.id); return r; }} />}
          {corrida?.estado === "lista" && estado.vista === "resumen" && <VistaResumen c={corrida} dominio={dominios.find((d) => d.id === corrida.dominio)} ir={ir} />}
          {corrida?.estado === "lista" && estado.vista === "matriz" && <VistaMatriz c={corrida} sel={estado.req} sec={estado.sec} ir={ir} />}
          {corrida?.estado === "lista" && estado.vista === "mapa" && <VistaMapa c={corrida} ir={ir} />}
          {corrida?.estado === "lista" && estado.vista === "visor" && <VistaVisor c={corrida} req={sel} v={sel ? vers.get(sel.id) : undefined} ir={ir} />}
          {corrida?.estado === "lista" && estado.vista === "hallazgos" && <VistaHallazgos c={corrida} reqs={reqs} revisar={revisar} ir={ir} />}
          {corrida?.estado === "lista" && estado.vista === "seguimiento" && <VistaSeguimiento c={corrida} candidatas={lista} ir={ir} abrir={(id) => void abrir(id)} />}
          {corrida?.estado === "lista" && estado.vista === "agentes" && <VistaAgentes c={corrida} />}
          {estado.vista === "dominios" && <VistaDominios dominios={dominios} taxonomia={taxonomia} />}
        </div>
      </main>

      {conPanel && (
        <aside className="panel" aria-label="Detalle">
          {sel && corrida ? <PanelRequisito c={corrida} r={sel} v={vers.get(sel.id)} ir={ir} cerrar={() => setPanelMovil(false)} />
            : <PanelAgentes c={corrida} />}
        </aside>
      )}
      {nuevo && <NuevoEncargo dominios={dominios} config={config} cerrar={() => setNuevo(false)} creado={async (id) => { setNuevo(false); location.hash = "/resumen"; await cargar(id); }} />}
      {pideAcceso && <Acceso entrar={async (t) => { await api.acceso(t); await cargar(); }} />}
      {guia !== null && corrida?.estado === "lista" && <Guia paso={guia} setPaso={setGuia} ir={ir} c={corrida} cerrar={() => { localStorage.setItem("valida.guia", "1"); setGuia(null); }} />}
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
        {m ? <div className="tarjeta"><div className="rot">Calidad medida <span>fixture</span></div><div className="cifra">{pct(m.recall)}</div><p className="nota">recall · precisión {pct(m.precision)} contra defectos sembrados</p></div>
          : <div className="tarjeta"><div className="rot">Por revisar</div><div className="cifra" style={{ color: "var(--at)" }}>{hallazgosDe(c).filter((h) => !c.revisiones[h.clave] || c.revisiones[h.clave]!.estado === "pendiente").length}</div><p className="nota">borradores de hallazgo esperando tu decisión</p></div>}
      </div>

      <div className="tarjeta" style={{ marginTop: 12 }}>
        <div className="rot">Distribución de veredictos</div>
        <div className="apilada" role="img" aria-label="Distribución de veredictos">
          {ORDEN_VEREDICTOS.map((k) => <i key={k} className={`c-${claseVeredicto(k)}`} style={{ width: `${(100 * (c.conteo[k] ?? 0)) / total}%` }} />)}
        </div>
        <div className="leyenda">{ORDEN_VEREDICTOS.map((k) => <span key={k}><i className={`k c-${claseVeredicto(k)}`} />{k} <b>{c.conteo[k] ?? 0}</b></span>)}</div>
        {m && <p className="nota">El documento de prueba tiene 6 páginas y la norma 168 requisitos: la mayoría de los «No» son ausencias, cada una con su búsqueda documentada.</p>}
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
function VistaMatriz({ c, sel, sec, ir }: { c: Corrida; sel: string | null; sec: string | null; ir: Ir }) {
  const [filtro, setFiltro] = useState<string | null>(null);
  const [familia, setFamilia] = useState("");
  const [q, setQ] = useState("");
  const vers = new Map(c.consolidado.veredictos.map((v) => [v.requisitoId, v]));
  const familias = [...new Set(c.requisitos.map((r) => r.familia))].sort();
  const filas = c.requisitos.filter((r) => {
    const v = vers.get(r.id);
    if (filtro && v?.cumple !== filtro) return false;
    if (familia && r.familia !== familia) return false;
    if (sec && r.seccion !== sec) return false;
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
        {sec && <button className="chip" aria-pressed="true" onClick={() => ir("matriz", sel)} title="Quitar el filtro de sección">Sección: {sec} ✕</button>}
        <input className="campo" placeholder="Buscar requisito, sección u observación" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
      </div>
      <div className="marco-tabla">
        <table className="tabla matriz">
          <thead><tr><th>Sección CMF</th><th>Resumen</th><th className="ocultar-movil">Qué revisar</th><th>Cumple</th><th>Evidencia (página)</th><th className="ocultar-movil">Observaciones</th></tr></thead>
          <tbody>
            {filas.map((r) => {
              const v = vers.get(r.id);
              return (
                <tr key={r.id} aria-selected={sel === r.id} onClick={() => ir("matriz", r.id, sec)} onDoubleClick={() => ir("visor", r.id)}>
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

/* ── Mapa de la norma ────────────────────────────────────────────────────── */
const clase = (k: ClaseMapa) => (k === "Sin veredicto" ? "sv" : claseVeredicto(k));
const pags = (p: [number, number]) => (p[0] === p[1] ? `p. ${p[0]}` : `pp. ${p[0]}–${p[1]}`);

function Franja({ conteo, total }: { conteo: Record<ClaseMapa, number>; total: number }) {
  if (!total) return <div className="apilada vacia" aria-hidden="true" />;
  const txt = CLASES_MAPA.filter((k) => conteo[k]).map((k) => `${k}: ${conteo[k]}`).join(" · ");
  return <div className="apilada" role="img" aria-label={txt} title={txt}>{CLASES_MAPA.map((k) => conteo[k] ? <i key={k} className={`c-${clase(k)}`} style={{ width: `${(100 * conteo[k]) / total}%` }} /> : null)}</div>;
}

function VistaMapa({ c, ir }: { c: Corrida; ir: Ir }) {
  const [m, setM] = useState<MapaNorma | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [irA, setIrA] = useState<string | null>(null);
  // Desde «Dónde se concentran»: abre la sección y la trae a la vista.
  useEffect(() => {
    if (!irA) return;
    document.querySelector(`[data-seccion="${CSS.escape(irA)}"]`)?.scrollIntoView({ block: "start" });
    setIrA(null);
  }, [irA]);
  useEffect(() => {
    let vivo = true;
    setErr(null); setM(null); setAbierta(null);
    api.mapa(c.id).then((x) => { if (vivo) setM(x); }, (e: Error) => { if (vivo) setErr(e.message); });
    return () => { vivo = false; };
  }, [c.id]);
  if (err) return <div className="tarjeta vacio">{err}</div>;
  if (!m) return <div className="tarjeta vacio">Armando el mapa…</div>;
  const secciones = m.partes.flatMap((p) => p.secciones);
  const foco = [...secciones].filter((s) => s.conteo.No).sort((a, b) => b.conteo.No - a.conteo.No || b.conObservacion - a.conObservacion).slice(0, 3);
  const Seccion = ({ s, titulo }: { s: FilaMapa; titulo: string }) => {
    const on = abierta === s.seccion;
    return (
      <div className={`mapa-sec ${on ? "on" : ""} ${s.estado === "no exigible" ? "nx" : ""}`} data-seccion={s.seccion}>
        <button className="mapa-fila" aria-expanded={on} disabled={!s.total} onClick={() => setAbierta(on ? null : s.seccion)}>
          <span className="t">{titulo}<small>{pags(s.paginas)}{s.estado === "no exigible" ? " · no exigible" : ""}</small></span>
          <Franja conteo={s.conteo} total={s.total} />
          <span className="n"><b className={s.conteo.No ? "rojo" : ""}>{s.conteo.No}</b> No · {s.total}</span>
        </button>
        {on && (
          <div className="mapa-req">
            <div className="filtros" style={{ marginBottom: 8 }}>
              {s.requisitos.map((r) => <button key={r.id} className="chip" title={`${r.cumple}. Abre la cita en el visor`} onClick={() => ir("visor", r.id)}><i className={`k c-${clase(r.cumple)}`} />{r.id}</button>)}
            </div>
            <button className="btn" onClick={() => ir("matriz", null, s.seccion)}>Ver estos {s.total} en la matriz</button>
            {s.nota && <p className="nota">{s.nota}</p>}
          </div>
        )}
        {!on && s.estado === "no exigible" && s.nota && <p className="nota" style={{ margin: "0 0 6px" }}>{s.nota}</p>}
      </div>
    );
  };
  return (
    <>
      <div className="tarjeta">
        <div className="rot">Dónde se concentran los «No»</div>
        <div className="filtros mapa-foco" style={{ marginBottom: 0 }}>
          {foco.map((s) => <button key={s.seccion} className="chip" style={{ ["--c" as string]: "var(--danger)" }} onClick={() => { setAbierta(s.seccion); setIrA(s.seccion); }}><i className="k c-no" />{s.seccion} <b>{s.conteo.No}</b></button>)}
          {!foco.length && <span className="nota" style={{ marginTop: 0 }}>Ninguna sección tiene requisitos con «No».</span>}
        </div>
        <div className="leyenda" style={{ marginTop: 14 }}>{CLASES_MAPA.filter((k) => k !== "Sin veredicto" || m.conteo[k]).map((k) => <span key={k}><i className={`k c-${clase(k)}`} />{k} <b>{m.conteo[k]}</b></span>)}</div>
        {m.sinSeccion.length > 0 && <p className="nota" style={{ color: "var(--at)" }}>Requisitos cuya sección no está en la cobertura del marco: {m.sinSeccion.join(", ")}.</p>}
      </div>
      {m.partes.map((p) => (
        <section key={p.parte} className="mapa-parte">
          <h2 className="sec-t"><span className="mono">{p.parte}</span> {p.titulo} <small>{pags(p.paginas)} · {p.total} requisitos{p.total ? ` · ${Math.round((100 * p.conObservacion) / p.total)}% con observación` : ""}</small></h2>
          <div className="tarjeta mapa-lista">
            {p.secciones.length > 1 && <Franja conteo={p.conteo} total={p.total} />}
            {p.secciones.map((s) => <Seccion key={s.seccion} s={s} titulo={p.secciones.length > 1 ? s.seccion : "Toda la sección"} />)}
          </div>
        </section>
      ))}
    </>
  );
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
  // Corrida de la fase 5: grupos A–D. Corridas de VALIDA: un grupo por lote «familia-n», agrupados por familia.
  const grupos = new Map<string, { nombre: string; modelo: string; familias: string; vs: Veredicto[] }>();
  for (const v of c.consolidado.veredictos) {
    const fijo = GRUPOS[v.grupo];
    const fam = v.grupo.replace(/-\d+$/, "");
    const k = fijo ? v.grupo : fam;
    if (!grupos.has(k)) grupos.set(k, fijo ? { ...fijo, vs: [] } : { nombre: c.especialistas.find((e) => e.id === fam)?.nombre ?? fam, modelo: "opus", familias: fam, vs: [] });
    grupos.get(k)!.vs.push(v);
  }
  return (
    <div className="agentes">
      {[...grupos.entries()].map(([g, a]) => {
        const citas = a.vs.flatMap((v) => v.evidencias);
        return (
          <div className="agente estado-c done" key={g}>
            <span className="av">{g.slice(0, 1).toUpperCase()}</span>
            <div><b>{a.nombre}</b><span>{a.vs.length} requisitos · {citas.filter((e) => e.verificada).length}/{citas.length} citas verificadas · {a.familias}</span></div>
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
const hallazgosDe = (c: Corrida): Borrador[] => borradoresHallazgos(c) as Borrador[];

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

/* ── Seguimiento entre revisiones ────────────────────────────────────────── */
const CLASE_SEG: Record<EstadoSeguimiento, string> = { resuelta: "si", mejoro: "mej", abierta: "obs", empeoro: "no", nueva: "nue", "sin-observacion": "na", "sin-comparacion": "na" };
const CAMBIOS: EstadoSeguimiento[] = ["resuelta", "mejoro", "empeoro", "nueva"];
const ORDEN_SEG: EstadoSeguimiento[] = ["resuelta", "mejoro", "abierta", "empeoro", "nueva", "sin-observacion", "sin-comparacion"];
const fecha = (f: string) => new Date(f).toLocaleDateString("es-CL");

function EstadoSeg({ e }: { e: EstadoSeguimiento }) {
  return <span className={`ver ${CLASE_SEG[e]}`} title={DESCRIPCION_ESTADO[e]}><i />{NOMBRE_ESTADO[e]}</span>;
}

function VistaSeguimiento({ c, candidatas, ir, abrir }: { c: Corrida; candidatas: ResumenCorrida[]; ir: (v: Vista, r?: string | null) => void; abrir: (id: string) => void }) {
  const [contra, setContra] = useState("");
  const [r, setR] = useState<RespuestaSeguimiento | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<EstadoSeguimiento | "cambios" | null>("cambios");
  const [q, setQ] = useState("");
  useEffect(() => { setContra(""); setFiltro("cambios"); }, [c.id]);
  useEffect(() => {
    let vivo = true;
    setErr(null);
    api.seguimiento(c.id, contra || undefined).then((x) => { if (vivo) setR(x); }, (e: Error) => { if (vivo) setErr(e.message); });
    return () => { vivo = false; };
  }, [c.id, contra]);
  const reqs = useMemo(() => new Map(c.requisitos.map((x) => [x.id, x])), [c]);
  if (err) return <div className="tarjeta vacio">{err}</div>;
  if (!r) return <div className="tarjeta vacio">Comparando revisiones…</div>;
  const s = r.seguimiento;
  const otra = (id: string) => candidatas.find((x) => x.id === id);
  const selector = r.candidatas.length > 0 && (
    <select className="campo" aria-label="Revisión anterior" value={s?.anterior.id ?? ""} onChange={(e) => setContra(e.target.value)}>
      {!s && <option value="">Elige una revisión para comparar</option>}
      {r.candidatas.map((x) => <option key={x.id} value={x.id}>{otra(x.id) ? nombreDoc(otra(x.id)!) : x.id} · {fecha(x.fecha)}{x.anterior ? "" : " · posterior"}</option>)}
    </select>
  );
  if (!s) return (
    <div className="tarjeta">
      <div className="rot">Sin revisión anterior</div>
      <p className="nota" style={{ marginTop: 0 }}>
        {r.candidatas.length
          ? "No hay una revisión del mismo marco anterior a esta. Puedes compararla contra una posterior, pero la lectura va al revés: lo «resuelto» sería lo que la versión nueva empeoró."
          : "Este es el único encargo con este marco. Cuando revises la versión siguiente del documento (o el del próximo año), aquí verás qué pasó con cada observación."}
      </p>
      {r.candidatas.length > 0 && <div className="filtros" style={{ marginTop: 14, marginBottom: 0 }}>
        {selector}
        {r.candidatas.map((x) => <button key={x.id} className="btn" onClick={() => abrir(x.id)}>Abrir {otra(x.id) ? nombreDoc(otra(x.id)!) : x.id}</button>)}
      </div>}
    </div>
  );
  const alReves = !r.candidatas.find((x) => x.id === s.anterior.id)?.anterior;
  const n = (e: EstadoSeguimiento) => s.conteo[e];
  const filas = s.filas.filter((f) => {
    if (filtro === "cambios" && !CAMBIOS.includes(f.estado)) return false;
    if (filtro && filtro !== "cambios" && f.estado !== filtro) return false;
    const x = reqs.get(f.requisitoId);
    if (q && !`${f.requisitoId} ${x?.seccion ?? ""} ${x?.resumen ?? ""} ${f.antes?.observacion ?? ""} ${f.ahora?.observacion ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });
  const tarjeta = (e: EstadoSeguimiento, rot: string, nota: string, color: string, extra = 0) => (
    <button className={`tarjeta seg-t ${filtro === e ? "on" : ""}`} onClick={() => setFiltro(filtro === e ? "cambios" : e)} aria-pressed={filtro === e}>
      <div className="rot">{rot}</div><div className="cifra" style={{ color }}>{n(e) + extra}</div><p className="nota">{nota}</p>
    </button>
  );
  return (
    <>
      <div className="filtros">
        <span className="nota" style={{ margin: 0 }}>Comparado contra</span>
        {selector}
        <a className="btn" href={api.exportar(c.id, "matriz.xlsx", s.anterior.id)} download title="Matriz con las hojas «Seguimiento» y «Seguimiento hallazgos»">Excel con seguimiento</a>
      </div>
      {alReves && <p className="nota" style={{ color: "var(--warn)", marginTop: -4, marginBottom: 12 }}>Esa revisión es posterior a la actual: la comparación va al revés.</p>}
      <div className="rejilla r5">
        {tarjeta("resuelta", "Resueltas", "tenían observación y ahora cumplen", "var(--done)")}
        {tarjeta("mejoro", "Mejoraron", "de «No» a «Sí, con observaciones»", "var(--accent)")}
        {tarjeta("abierta", "Siguen abiertas", "mismo veredicto con observación", "var(--warn)")}
        {tarjeta("empeoro", "Empeoraron", "de «Sí, con observaciones» a «No»", "var(--danger)")}
        {tarjeta("nueva", "Nuevas", "cumplían y ahora tienen observación", "var(--violet)")}
      </div>

      <div className="filtros" style={{ marginTop: 16 }}>
        <button className="chip" aria-pressed={filtro === "cambios"} onClick={() => setFiltro("cambios")}>Cambios <b>{CAMBIOS.reduce((k, e) => k + n(e), 0)}</b></button>
        {ORDEN_SEG.filter((e) => n(e) > 0).map((e) => (
          <button key={e} className="chip" aria-pressed={filtro === e} onClick={() => setFiltro(filtro === e ? "cambios" : e)}><i className={`k c-seg-${CLASE_SEG[e]}`} />{NOMBRE_ESTADO[e]} <b>{n(e)}</b></button>
        ))}
        <button className="chip" aria-pressed={filtro === null} onClick={() => setFiltro(null)}>Todos <b>{s.filas.length}</b></button>
        <input className="campo" placeholder="Buscar requisito u observación" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar en el seguimiento" />
      </div>
      <div className="marco-tabla">
        <table className="tabla seguimiento">
          <thead><tr><th>Requisito</th><th>Estado</th><th>Antes · {fecha(s.anterior.fecha)}</th><th>Ahora · {fecha(s.actual.fecha)}</th><th>Qué cambió</th></tr></thead>
          <tbody>
            {filas.map((f) => {
              const x = reqs.get(f.requisitoId);
              const igual = f.antes?.observacion === f.ahora?.observacion;
              return (
                <tr key={f.requisitoId} onClick={() => ir("visor", f.requisitoId)} title="Abrir la evidencia actual en el visor">
                  <td><span className="mono">{f.requisitoId}</span><div style={{ color: "var(--t3)", fontSize: 12.5, marginTop: 2 }}>{x?.seccion}</div></td>
                  <td><EstadoSeg e={f.estado} /></td>
                  <td>{f.antes ? <Veredict c={f.antes.cumple} /> : <span className="ev nada">sin veredicto</span>}</td>
                  <td>{f.ahora ? <Veredict c={f.ahora.cumple} /> : <span className="ev nada">sin veredicto</span>}</td>
                  <td className="cambio">
                    {f.ahora?.observacion && <p className="f">{f.ahora.observacion}</p>}
                    {f.antes?.observacion && !igual && <p className="antes"><b>Antes:</b> {f.antes.observacion}</p>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filas.length === 0 && <div className="vacio">Ningún requisito con estos filtros.</div>}
      </div>

      <h2 className="sec-t">Hallazgos aprobados en la revisión anterior</h2>
      {s.hallazgos.length === 0
        ? <div className="tarjeta"><p className="nota" style={{ marginTop: 0 }}>La revisión anterior no tiene hallazgos aprobados. Cuando apruebes hallazgos en un encargo, el siguiente que compares contra él te dirá cuáles se cerraron y cuáles siguen pendientes.</p></div>
        : <div className="rejilla r2">
          {s.hallazgos.map((h) => (
            <div key={h.clave} className={`ins estado-c ${h.estado === "cerrado" ? "done" : h.estado === "pendiente" ? "danger" : "violet"}`}>
              <div className="q" style={{ justifyContent: "space-between" }}>
                <span>{h.titulo}</span>
                <span className={`ver ${h.estado === "cerrado" ? "si" : h.estado === "pendiente" ? "no" : "nue"}`}><i />{h.estado === "por-confirmar" ? "por confirmar" : h.estado}</span>
              </div>
              <p>{h.texto}</p>
              {h.evidenciasAntes.map((e, i) => <blockquote key={i}>«{e.cita}» <span className="mono" style={{ color: "var(--dim)" }}>p. {e.pagina} (antes)</span></blockquote>)}
              <p style={{ marginTop: 10 }}><b>Ahora:</b> {h.motivo}</p>
              {h.requisitos[0] && <div className="acc"><button onClick={() => ir("visor", h.requisitos[0])}>Ver evidencia actual</button></div>}
            </div>
          ))}
        </div>}

      {s.incoherencias.length > 0 && <>
        <h2 className="sec-t">Coherencia interna</h2>
        <div className="marco-tabla"><table className="tabla">
          <thead><tr><th>Incoherencia</th><th>Estado</th><th>Qué decía</th></tr></thead>
          <tbody>{s.incoherencias.map((i) => {
            const b = i.antes ?? i.ahora!;
            const e: EstadoSeguimiento = i.estado === "cerrada" ? "resuelta" : i.estado === "sigue" ? "abierta" : i.estado === "nueva" ? "nueva" : "sin-comparacion";
            return (
              <tr key={(i.antes?.id ?? "") + (i.ahora?.id ?? "")} style={{ cursor: "default" }}>
                <td><span className="mono">{i.antes ? i.antes.id : `nueva ${i.ahora!.id}`}</span><div style={{ color: "var(--t3)", fontSize: 12.5, marginTop: 2 }}>{b.tipo.replace(/_/g, " ")}</div></td>
                <td><span className={`ver ${CLASE_SEG[e]}`}><i />{i.estado === "cerrada" ? "Cerrada" : i.estado === "sigue" ? "Sigue" : i.estado === "nueva" ? "Nueva" : "Por confirmar"}</span></td>
                <td className="f">{b.descripcion}</td>
              </tr>
            );
          })}</tbody>
        </table></div>
        <p className="nota">«Cerrada» significa que el chequeo de coherencia de la revisión actual no encontró una incoherencia de ese tipo. «Sigue» exige que repita al menos una cita.</p>
      </>}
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
          </> : <p className="nota">Corrida sin verdad de terreno: no hay medición.{c.ejecutor.startsWith("Demostración") ? ` ${c.ejecutor}` : ""}</p>}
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
  { vista: "mapa", titulo: "3 · Mapa de la norma", texto: <p>La misma matriz, vista por <b>sección de la norma</b> (I a V y anexos, con sus páginas): cada franja se colorea con sus veredictos y arriba ves dónde se concentran los «No». Toca una sección para ver sus requisitos: cada uno abre su cita en el visor, o los ves todos juntos en la matriz. También va como hoja en el Excel.</p> },
  { vista: "visor", req: "A1-17", titulo: "4 · Visor de evidencia", texto: <p>La cita aparece <b>resaltada en su página</b>. En la pestaña <b>Norma</b> ves qué exige la regulación, también resaltado. Si una cita no existiera textualmente en esa página, el sistema rechaza el veredicto y no resalta nada: así no hay conclusiones inventadas.</p> },
  { vista: "hallazgos", titulo: "5 · Hallazgos: tú decides", texto: <p>Los agentes proponen; tú apruebas o rechazas cada hallazgo y queda registrado con fecha. La <b>severidad</b> se asigna solo con <b>tu escala</b>: mientras no la cargues, dice «pendiente». El informe solo se genera con hallazgos aprobados.</p> },
  { vista: "seguimiento", titulo: "6 · Seguimiento", texto: <p>Cuando revisas la versión corregida de un documento, o el del año siguiente, VALIDA lo compara con la revisión anterior del mismo marco: qué observaciones se <b>resolvieron</b>, cuáles <b>siguen abiertas</b>, cuáles <b>empeoraron</b> y cuáles son <b>nuevas</b>, y qué pasó con los hallazgos que ya aprobaste. En el ejemplo, abre el encargo «IAPE Banco Austral Demo v2 (corregido)».</p> },
  { vista: "agentes", titulo: "7 · Agentes", texto: <p>Cada familia de requisitos la revisa un especialista distinto (gobernanza, capital, tensión, mercado) y otro agente revisa que las cifras del documento cuadren entre sí. Aquí ves qué hizo cada uno y, en los casos de prueba, contra cuántos errores sembrados se midió.</p> },
  {
    vista: "dominios", titulo: "8 · Cualquier organización", texto: <>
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

/* ── Encargos: nuevo, pendiente, acceso ──────────────────────────────────── */
const ESTADOS: Record<string, string> = { pendiente: "por ejecutar", ejecutando: "agentes trabajando…", lista: "lista", error: "error" };

function VistaPendiente({ c, config, ejecutar, importar }: { c: Corrida; config: Config | null; ejecutar: () => Promise<void>; importar: (archivos: File[]) => Promise<ResultadoImportacion> }) {
  const [enviando, setEnviando] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const p = c.progreso;
  const disponible = !!config?.agentes.disponible;
  return (
    <div className="rejilla r2">
      <div className={`tarjeta estado-c ${c.estado === "ejecutando" ? "work" : c.estado === "error" ? "danger" : ""}`}>
        <div className="rot">Encargo <span>{ESTADOS[c.estado]}</span></div>
        <h2 style={{ margin: "6px 0 4px" }}>{nombreDoc(c)}</h2>
        <p className="nota">{c.documento.paginas} páginas · marco {c.dominio} · SHA-256 {c.documento.sha256.slice(0, 12)}…</p>
        {c.estado === "pendiente" && <>
          <p>El documento ya está leído y sus páginas indexadas. Falta que los agentes especialistas lo contrasten requisito por requisito.</p>
          <button className="btn pri" disabled={!disponible || enviando} onClick={async () => { setEnviando(true); setErr(null); try { await ejecutar(); } catch (e) { setErr((e as Error).message); } finally { setEnviando(false); } }}>
            {enviando ? "Iniciando…" : "Ejecutar agentes"}
          </button>
          {!disponible && <p className="nota" style={{ marginTop: 10 }}>{config?.agentes.motivo ?? "Cargando configuración…"}</p>}
        </>}
        {c.estado === "ejecutando" && <>
          <p>{p?.fase ?? "iniciando"} · {p?.hechas ?? 0}/{p?.total ?? "?"} tareas</p>
          <div className="barra-xp"><i style={{ width: `${p ? (100 * p.hechas) / Math.max(1, p.total) : 3}%` }} /></div>
          <p className="nota">Puedes cerrar esta vista: el progreso queda guardado en el encargo.</p>
        </>}
        {c.estado === "error" && <p>La ejecución se detuvo: {c.error}. No se guardó ningún veredicto parcial.</p>}
        {err && <p className="nota" style={{ color: "var(--danger)" }}>{err}</p>}
      </div>
      {(c.estado === "pendiente" || c.estado === "error") && <RevisionClaudeCode c={c} destacado={!disponible} importar={importar} />}
      <div className="tarjeta">
        <div className="rot">Qué hará VALIDA</div>
        <ol className="pasos-lista">
          <li><b>Especialistas</b> ({config?.agentes.modelos.especialista ?? "opus"}) por familia del marco: un veredicto por requisito, con cita literal y página.</li>
          <li><b>Verificador</b> (código): cada cita se busca en su página; si falla, vuelve al especialista una vez para corregirla.</li>
          <li><b>Coherencia</b> ({config?.agentes.modelos.coherencia ?? "sonnet"}): cifras y afirmaciones del documento que no cuadran entre sí.</li>
          <li><b>Tú</b> apruebas o rechazas los hallazgos. Solo lo aprobado va al informe Word.</li>
        </ol>
      </div>
    </div>
  );
}

/** Revisión hecha en Claude Code (sin clave de API): baja el paquete, sube los salida-*.json. */
function RevisionClaudeCode({ c, destacado, importar }: { c: Corrida; destacado: boolean; importar: (archivos: File[]) => Promise<ResultadoImportacion> }) {
  const [subiendo, setSubiendo] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const subir = async (lista: FileList | null) => {
    const fs = [...(lista ?? [])].filter((f) => /^salida-.+\.json$/i.test(f.name));
    if (!fs.length) { setErr("Elige los archivos salida-*.json que dejó Claude Code."); return; }
    setSubiendo(true); setErr(null);
    try { await importar(fs); } catch (e) { setErr((e as Error).message); setSubiendo(false); }
  };
  return (
    <div className="tarjeta">
      <div className="rot">{destacado ? "Sin clave de API" : "Alternativa"} <span>revisión en Claude Code</span></div>
      <ol className="pasos-lista">
        <li>Descarga el paquete: documento, requisitos por familia e instrucciones.</li>
        <li>Descomprímelo, ábrelo en Claude Code y pídele «Sigue INSTRUCCIONES.md».</li>
        <li>Importa los <span className="mono">salida-*.json</span>: VALIDA verifica cada cita por código y arma la matriz y los hallazgos.</li>
      </ol>
      <div className="guia-pie" style={{ justifyContent: "flex-start" }}>
        <a className={`btn ${destacado ? "pri" : ""}`} href={api.paquete(c.id)} download>Descargar paquete</a>
        <label className="btn" aria-disabled={subiendo}>
          {subiendo ? "Verificando citas…" : "Importar revisión"}
          <input type="file" accept=".json,application/json" multiple hidden disabled={subiendo} onChange={(e) => { void subir(e.target.files); e.target.value = ""; }} />
        </label>
      </div>
      <p className="nota" style={{ marginTop: 10 }}>El paquete incluye el documento: procésalo solo donde tengas autorización para hacerlo.</p>
      {err && <p className="nota" style={{ color: "var(--danger)" }}>{err}</p>}
    </div>
  );
}

function NuevoEncargo({ dominios, config, cerrar, creado }: { dominios: DominioApi[]; config: Config | null; cerrar: () => void; creado: (id: string) => Promise<void> }) {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [dominio, setDominio] = useState(dominios[0]?.id ?? "");
  const [subiendo, setSubiendo] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [arrastre, setArrastre] = useState(false);
  const enviar = async () => {
    if (!archivo || !dominio) return;
    setSubiendo(true); setErr(null);
    try { const { id } = await api.crearEncargo(archivo, dominio); await creado(id); }
    catch (e) { setErr((e as Error).message); setSubiendo(false); }
  };
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="nuevo-t" onKeyDown={(e) => e.key === "Escape" && cerrar()}>
      <div className="tarjeta modal-card">
        <h2 id="nuevo-t">Nuevo encargo</h2>
        <p className="nota">Sube el documento a revisar y elige contra qué marco contrastarlo. El archivo queda en este equipo.</p>
        <label className={`soltar ${arrastre ? "on" : ""} ${archivo ? "lleno" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setArrastre(true); }} onDragLeave={() => setArrastre(false)}
          onDrop={(e) => { e.preventDefault(); setArrastre(false); const f = e.dataTransfer.files[0]; if (f) setArchivo(f); }}>
          <input type="file" accept="application/pdf,.pdf" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
          {archivo ? <><b>{archivo.name}</b><small>{(archivo.size / 1024).toFixed(0)} KB · clic para cambiar</small></> : <><b>Arrastra un PDF aquí</b><small>o haz clic para elegirlo · debe tener texto (no escaneado)</small></>}
        </label>
        <label className="campo">Marco de referencia
          <select value={dominio} onChange={(e) => setDominio(e.target.value)}>
            {dominios.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select>
        </label>
        {config && !config.agentes.disponible && <p className="nota">Podrás crear el encargo y ver el documento; para ejecutar los agentes falta configurar un endpoint de modelo autorizado.</p>}
        {err && <p className="nota" style={{ color: "var(--danger)" }}>{err}</p>}
        <div className="guia-pie">
          <button className="btn" onClick={cerrar}>Cancelar</button>
          <button className="btn pri" disabled={!archivo || !dominio || subiendo} onClick={enviar}>{subiendo ? "Leyendo documento…" : "Crear encargo"}</button>
        </div>
      </div>
    </div>
  );
}

function Acceso({ entrar }: { entrar: (token: string) => Promise<void> }) {
  const [t, setT] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="modal">
      <form className="tarjeta modal-card" onSubmit={async (e) => { e.preventDefault(); setErr(null); try { await entrar(t.trim()); } catch (x) { setErr((x as Error).message); } }}>
        <Marca />
        <h2>VALIDA privada</h2>
        <p className="nota">Esta instancia está protegida. Ingresa el token de acceso que muestra la app de escritorio (Ajustes → Acceso remoto).</p>
        <label className="campo">Token<input type="password" autoComplete="current-password" value={t} onChange={(e) => setT(e.target.value)} autoFocus /></label>
        {err && <p className="nota" style={{ color: "var(--danger)" }}>{err}</p>}
        <div className="guia-pie"><span /><button className="btn pri" disabled={!t.trim()}>Entrar</button></div>
      </form>
    </div>
  );
}
