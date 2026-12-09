import { describe, it, expect } from "vitest";
import { verificarCita, type PaginaTexto } from "../src/index.js";

// Texto que imita la extracción de un PDF ficticio (Banco Austral Demo S.A.)
const p1 = [
  "3. Pruebas de tensión",
  "El Banco Austral Demo S.A. realiza pruebas de tensión trimes-",
  "trales sobre la cartera comercial, con un escenario base y dos esce-",
  "narios adversos. La PD estresada se calcula con un factor de 1,35 sobre la PD base.",
  "El objetivo de capital interno es 10,5% de los activos ponderados por riesgo.",
  "La “definición de incumplimiento” corresponde a 90 días de mora.",
  "Los parámetros se recalibran anualmente — salvo eventos materiales.",
  "La ﬁjación de límites es responsabilidad del Comité de Riesgos.",
  "El modelo pre-",
  "aprobado por el Directorio usa datos desde 2015.",
  "El capital  se proyecta a tres años.",
  "La metodolo­gía se revisa cada dos años.",
  "La validación independiente es anual.",
].join("\n");
const p2 = [
  "4. Gobernanza",
  "El Directorio aprueba el IAPE una vez al año.",
  "El banco no realiza pruebas de tensión inversas.",
  "El ratio objetivo es 110% del mínimo regulatorio.",
].join("\n");
const PAG: PaginaTexto[] = [{ n: 1, texto: p1 }, { n: 2, texto: p2 }];

const legitimos: [string, number, string][] = [
  ["exacta simple", 1, "El Banco Austral Demo S.A. realiza pruebas de tensión"],
  ["guion de fin de línea", 1, "pruebas de tensión trimestrales sobre la cartera comercial"],
  ["guion de fin de línea 2", 1, "con un escenario base y dos escenarios adversos"],
  ["comillas rectas vs tipográficas", 1, 'La "definición de incumplimiento" corresponde a 90 días de mora.'],
  ["comillas tipográficas exactas", 1, "La “definición de incumplimiento” corresponde"],
  ["raya vs guion", 1, "se recalibran anualmente - salvo eventos materiales"],
  ["ligadura fi", 1, "La fijación de límites es responsabilidad del Comité de Riesgos."],
  ["compuesto con guion al corte", 1, "El modelo pre-aprobado por el Directorio"],
  ["compuesto unido al corte", 1, "El modelo preaprobado por el Directorio"],
  ["NBSP y doble espacio", 1, "El capital se proyecta a tres años."],
  ["guion blando", 1, "La metodología se revisa cada dos años."],
  ["acento combinante en la página", 1, "La validación independiente es anual."],
  ["cita copiada con salto de línea", 1, "La PD estresada se calcula con un factor de 1,35\nsobre la PD base."],
  ["cifra exacta", 1, "El objetivo de capital interno es 10,5% de los activos ponderados por riesgo."],
  ["página 2 exacta", 2, "El Directorio aprueba el IAPE una vez al año."],
  ["espacios al borde de la cita", 2, "  El banco no realiza pruebas de tensión inversas.  "],
  ["cruza título y párrafo", 1, "3. Pruebas de tensión El Banco Austral"],
  ["tabulador en la cita", 2, "El ratio objetivo es\t110% del mínimo regulatorio."],
  ["guion no separable en la cita", 1, "El modelo pre‑aprobado por el Directorio"],
  ["acento combinante en la cita", 1, "El Banco Austral Demo S.A. realiza pruebas de tensión trimestrales"],
];

const adversariales: [string, number, string, string?][] = [
  ["cifra alterada", 1, "un factor de 1,36 sobre la PD base"],
  ["porcentaje alterado", 1, "El objetivo de capital interno es 10,6% de los activos"],
  ["separador decimal cambiado", 1, "El objetivo de capital interno es 10.5% de los activos"],
  ["negación eliminada", 2, "El banco realiza pruebas de tensión inversas."],
  ["negación agregada", 2, "El Directorio no aprueba el IAPE una vez al año."],
  ["página equivocada", 1, "El Directorio aprueba el IAPE una vez al año.", "pagina_incorrecta"],
  ["paráfrasis", 1, "El Banco Austral Demo realiza stress tests trimestrales"],
  ["plural cambiado", 1, "El objetivo de capital interno es 10,5% de los activos ponderados por riesgos."],
  ["cita bajo el mínimo", 1, "10,5%", "cita_muy_corta"],
  ["cifra parcial dentro de otra (10 en 110)", 2, "10% del mínimo regulatorio"],
  ["empieza a mitad de palabra", 1, "ensión trimestrales sobre la cartera"],
  ["orden alterado", 1, "con dos escenarios adversos y un escenario base"],
  ["palabra insertada", 1, "realiza pruebas de tensión mensuales trimestrales"],
  ["año cambiado", 1, "aprobado por el Directorio usa datos desde 2016."],
  ["días cambiados", 1, "corresponde a 60 días de mora."],
  ["página inexistente", 9, "El Directorio aprueba el IAPE una vez al año.", "pagina_inexistente"],
  ["omite texto intermedio", 1, "pruebas de tensión trimestrales con un escenario base"],
  ["palabra cambiada", 1, "El objetivo de capital externo es 10,5% de los activos"],
  ["antónimo", 1, "anualmente — salvo eventos inmateriales."],
  ["órgano cambiado", 1, "La fijación de límites es responsabilidad del Comité de Auditoría."],
  ["horizonte cambiado", 1, "El capital se proyecta a cinco años."],
  ["frecuencia cambiada", 1, "La metodología se revisa cada tres años."],
  ["objeto cambiado", 1, "un factor de 1,35 sobre la PD estresada"],
  ["dígito extra", 1, "un factor de 1,355 sobre la PD base"],
  ["cita se extiende más allá del texto", 2, "El ratio objetivo es 110% del mínimo regulatorio. Adicionalmente"],
  ["cita vacía", 1, "   ", "cita_muy_corta"],
  ["cifra truncada al final", 1, "se calcula con un factor de 1,3"],
  ["parámetro cambiado", 1, "un factor de 1,35 sobre la LGD base"],
  ["cita verdadera en página equivocada (con guion)", 2, "pruebas de tensión trimestrales sobre la cartera comercial", "pagina_incorrecta"],
  ["símbolo eliminado", 1, "capital interno es 10,5 de los activos"],
  ["equivalente semántico", 2, "El IAPE es aprobado anualmente por el Directorio."],
  ["cartera cambiada", 1, "trimestrales sobre la cartera de consumo"],
];

describe("verificador: casos legítimos", () => {
  it.each(legitimos)("%s", (_n, pagina, cita) => {
    const r = verificarCita(PAG, { pagina, cita });
    expect(r.verificada, JSON.stringify(r)).toBe(true);
  });
});

describe("verificador: casos adversariales (0 falsos aceptados)", () => {
  it.each(adversariales)("%s", (_n, pagina, cita, motivo) => {
    const r = verificarCita(PAG, { pagina, cita });
    expect(r.verificada, JSON.stringify(r)).toBe(false);
    expect(r.estado).toBe("fallida");
    if (motivo) expect(r.motivo).toBe(motivo);
  });
  it("cuenta mínima de casos del criterio de aceptación", () => {
    expect(adversariales.length).toBeGreaterThanOrEqual(30);
    expect(legitimos.length).toBeGreaterThanOrEqual(20);
  });
});

describe("verificador: detalle", () => {
  it("distingue exacta de normalizada", () => {
    expect(verificarCita(PAG, { pagina: 1, cita: "El Banco Austral Demo S.A. realiza pruebas de tensión" }).estado).toBe("exacta");
    expect(verificarCita(PAG, { pagina: 1, cita: "La fijación de límites es responsabilidad" }).estado).toBe("normalizada");
  });
  it("el rango apunta al texto original (para resaltar)", () => {
    const r = verificarCita(PAG, { pagina: 1, cita: "pruebas de tensión trimestrales sobre la cartera comercial" });
    expect(p1.slice(r.rango!.inicio, r.rango!.fin)).toBe("pruebas de tensión trimes-\ntrales sobre la cartera comercial");
  });
  it("página equivocada informa dónde aparece pero no aprueba", () => {
    const r = verificarCita(PAG, { pagina: 1, cita: "El Directorio aprueba el IAPE una vez al año." });
    expect(r.paginasDondeAparece).toEqual([2]);
    expect(r.verificada).toBe(false);
  });
});
