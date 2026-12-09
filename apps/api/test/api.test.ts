import { describe, it, expect } from "vitest";
import { crearApp } from "../src/app.js";

describe("API fase 0", () => {
  it("/salud", async () => {
    const r = await crearApp().inject({ method: "GET", url: "/salud" });
    expect(r.json()).toEqual({ ok: true });
  });
  it("/dominios lista el paquete CMF con escala pendiente", async () => {
    const r = await crearApp().inject({ method: "GET", url: "/dominios" });
    const d = r.json().find((x: { id: string }) => x.id === "cmf-ran-21-13");
    expect(d).toMatchObject({ especialistas: 5, escala: "pendiente" });
    expect(d.marco.sha256).toBe("bfaf6fc61b25ba80b77abf9c258d15bc1650489f195d67d8bb2d5d1361e5c121");
  });
});
