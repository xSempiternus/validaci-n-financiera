import { describe, it, expect } from "vitest";
import { Veredicto, Hallazgo, Cumple, cargarDominio, validarSeveridad, coberturaRiesgos, TAXONOMIA } from "../src/index.js";

const ev = (verificada: boolean) => ({ id: "e1", documentoId: "d", pagina: 1, cita: "texto", verificada, metodo: verificada ? "exacta" as const : "fallida" as const });

describe("modelo", () => {
  it("rechaza «Parcial»", () => expect(Cumple.safeParse("Parcial").success).toBe(false));
  it("un Sí sin evidencia verificada se rechaza", () => {
    const r = Veredicto.safeParse({ requisitoId: "R1", cumple: "Sí", evidencias: [ev(false)], observacion: "", busquedaAusencia: null });
    expect(r.success).toBe(false);
  });
  it("un Sí con evidencia verificada pasa", () => {
    expect(Veredicto.safeParse({ requisitoId: "R1", cumple: "Sí", evidencias: [ev(true)], observacion: "", busquedaAusencia: null }).success).toBe(true);
  });
  it("un No sin evidencia exige búsqueda documentada", () => {
    const base = { requisitoId: "R1", cumple: "No", evidencias: [], observacion: "" };
    expect(Veredicto.safeParse({ ...base, busquedaAusencia: null }).success).toBe(false);
    expect(Veredicto.safeParse({ ...base, busquedaAusencia: "Buscado «escenario base» en secciones 3-5" }).success).toBe(true);
  });
  it("sin evidencia verificada no hay hallazgo", () => {
    const h = { id: "H1", ambito: "a", pruebaId: "P1", descripcion: "d", recomendacion: "r", severidad: "pendiente", estado: "borrador" };
    expect(Hallazgo.safeParse({ ...h, evidencias: [ev(false)] }).success).toBe(false);
    expect(Hallazgo.safeParse({ ...h, evidencias: [ev(true)] }).success).toBe(true);
  });
});

describe("dominios", () => {
  it("carga el paquete CMF y sus 6 especialistas", () => {
    const d = cargarDominio("dominios/cmf-ran-21-13");
    expect(d.especialistas.map((e) => e.id)).toEqual(["iape-pac", "tension", "metodologia", "datos", "gobernanza", "mercado"]);
  });
  it("taxonomía: el RAN 21-13 no cubre liquidez ni riesgo de modelo", () => {
    const d = cargarDominio("dominios/cmf-ran-21-13");
    expect(coberturaRiesgos(d.riesgos.map((r) => r.id)).sinMarco).toEqual(["liquidez", "modelo"]);
    expect(TAXONOMIA.length).toBe(12);
  });
  it("sin escala entregada la severidad queda «pendiente»", () => {
    const d = cargarDominio("dominios/cmf-ran-21-13");
    expect(d.escala).toBeNull();
    expect(validarSeveridad(d, "Alta")).toBe("pendiente");
  });
  it("la plantilla de dominio es válida", () => expect(cargarDominio("dominios/_plantilla").especialistas).toEqual([]));
});
