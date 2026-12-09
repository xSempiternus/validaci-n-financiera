import { describe, it, expect } from "vitest";
import { eq } from "drizzle-orm";
import { abrirBase, esquema as e } from "../src/index.js";

describe("base SQLite", () => {
  it("migra y guarda documento → evidencia → veredicto", async () => {
    const db = await abrirBase(":memory:");
    await db.insert(e.documento).values({ id: "doc-1", nombre: "m.pdf", tipo: "pdf", version: null, paginas: 4, sha256: "a".repeat(64), rol: "revisado" });
    await db.insert(e.evidencia).values({ id: "ev-1", documentoId: "doc-1", pagina: 2, cita: "texto", verificada: true, metodo: "exacta" });
    const r = await db.select().from(e.evidencia).where(eq(e.evidencia.id, "ev-1"));
    expect(r[0]?.verificada).toBe(true);
  });
  it("exige integridad referencial (evidencia de un documento inexistente falla)", async () => {
    const db = await abrirBase(":memory:");
    await expect(db.insert(e.evidencia).values({ id: "x", documentoId: "no-existe", pagina: 1, cita: "c", verificada: false, metodo: "fallida" })).rejects.toThrow();
  });
});
