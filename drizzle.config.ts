import { defineConfig } from "drizzle-kit";
export default defineConfig({ dialect: "sqlite", schema: "./packages/db/src/esquema.ts", out: "./packages/db/migraciones" });
