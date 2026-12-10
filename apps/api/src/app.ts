import Fastify from "fastify";
import { cargarDominio, coberturaRiesgos } from "@vf/core";
import { readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

/** API mínima de fase 0. Las rutas de encargos, matriz y hallazgos llegan en fases 5–8. */
export function crearApp(dirDominios = "dominios") {
  const app = Fastify({ logger: false });
  app.get("/salud", async () => ({ ok: true }));
  app.get("/dominios", async () =>
    readdirSync(dirDominios)
      .filter((d) => !d.startsWith("_") && existsSync(join(dirDominios, d, "dominio.yaml")))
      .map((d) => {
        const x = cargarDominio(join(dirDominios, d));
        return { id: x.id, nombre: x.nombre, especialistas: x.especialistas.length, escala: x.escala ? "cargada" : "pendiente", marco: x.marco, riesgos: coberturaRiesgos(x.riesgos.map((r) => r.id)) };
      }),
  );
  return app;
}
