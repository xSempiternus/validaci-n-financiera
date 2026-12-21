import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { parse } from "yaml";
import { cargarDominio, Verdad } from "@vf/core";
import { cargarRequisitos } from "@vf/marco";
import { ingerirPdf } from "@vf/ingesta";
import { medir } from "@vf/comparador";
import { ejecutar, type Llamador, type Pedido } from "../src/index.js";

const DIR = "data/corridas/2026-12-21-iape-austral/agentes";
const verdad = Verdad.parse(parse(readFileSync("data/fixtures/iape-austral/verdad.yaml", "utf8")));
const dominio = cargarDominio(`dominios/${verdad.dominio}`);
const requisitos = cargarRequisitos(dominio).requisitos;
const grabadas = new Map<string, any>();
for (const f of readdirSync(DIR).filter((f) => /^salida-[A-Z]\.json$/.test(f)))
  for (const v of JSON.parse(readFileSync(`${DIR}/${f}`, "utf8"))) grabadas.set(v.requisitoId, { busquedaAusencia: null, supuestos: [], ...v });
const coherencia = JSON.parse(readFileSync(`${DIR}/salida-coherencia.json`, "utf8"));

/** Réplica: devuelve lo que entregaron los subagentes de la fase 5, lote por lote. */
const replica = (pedidos: Pedido[] = []): Llamador => async (p) => {
  pedidos.push(p);
  if (p.rol === "coherencia") return { incoherencias: coherencia };
  return { veredictos: p.etiqueta.requisitos!.map((id) => grabadas.get(id)) };
};

describe("ejecutor de agentes", async () => {
  const doc = await ingerirPdf(readFileSync(verdad.documento.archivo), "iape.pdf");

  it("reproduce la corrida de la fase 5 (recall y precisión 100%) y respeta modelos y lotes", async () => {
    const pedidos: Pedido[] = [];
    const prog: number[] = [];
    const r = await ejecutar({ dominio, requisitos, documento: doc, llamar: replica(pedidos), alProgreso: (p) => prog.push(p.hechas) });
    expect(r.consolidado.veredictos).toHaveLength(168);
    expect(r.consolidado.citasFallidas).toHaveLength(0);
    const m = medir(verdad, r.consolidado);
    expect(m.recall).toBe(1);
    expect(m.precision).toBe(1);
    const esp = pedidos.filter((p) => p.rol === "especialista");
    expect(esp.every((p) => p.modelo === "claude-opus-5-5" && p.etiqueta.requisitos!.length <= 15)).toBe(true);
    expect(pedidos.find((p) => p.rol === "coherencia")!.modelo).toBe("claude-sonnet-5-5");
    // El documento va en el system (cacheable), idéntico en todas las llamadas de especialista.
    expect(new Set(esp.map((p) => p.sistema)).size).toBe(1);
    expect(esp[0]!.sistema).toContain("Banco Austral Demo");
    expect(prog.at(-1)).toBe(esp.length + 1);
  });

  it("devuelve las citas que no verifican al especialista y acepta la corrección", async () => {
    let rondas = 0;
    const base = replica();
    const llamar: Llamador = async (p) => {
      const r: any = await base(p);
      if (p.rol === "especialista" && p.etiqueta.requisitos!.includes("II.3-02") && !p.tarea.includes("NO aparecen literalmente")) {
        rondas++;
        return { veredictos: r.veredictos.map((v: any) => v.requisitoId === "II.3-02" ? { ...v, evidencias: [{ pagina: 3, cita: "El directorio aprueba el marco de apetito por riesgo cada año" }] } : v) };
      }
      return r;
    };
    const r = await ejecutar({ dominio, requisitos, documento: doc, llamar });
    expect(rondas).toBe(1);
    expect(r.consolidado.citasFallidas).toHaveLength(0);
    expect(r.llamadas.filter((l) => l.etiqueta.requisitos?.includes("II.3-02"))).toHaveLength(2);
  });

  it("una respuesta con formato inválido hace fallar la corrida (no se rellena)", async () => {
    const llamar: Llamador = async (p) => (p.rol === "coherencia" ? { incoherencias: [] } : { veredictos: [{ requisitoId: "x", cumple: "Parcial" }] });
    await expect(ejecutar({ dominio, requisitos, documento: doc, llamar })).rejects.toThrow();
  });
});
