import { crearApp } from "./app.js";
const app = crearApp();
await app.listen({ host: process.env.HOST ?? "127.0.0.1", port: Number(process.env.PUERTO ?? 4000) });
console.log("API en http://127.0.0.1:" + (process.env.PUERTO ?? 4000));
