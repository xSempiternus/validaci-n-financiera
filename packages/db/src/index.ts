import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { fileURLToPath } from "node:url";
import * as esquema from "./esquema.js";

export { esquema };
const MIGRACIONES = fileURLToPath(new URL("../migraciones", import.meta.url));

/** Abre (o crea) la base SQLite local y aplica migraciones. url: "file:datos.db" o ":memory:". */
export async function abrirBase(url = "file:data/validacion.db") {
  const cliente = createClient({ url });
  await cliente.execute("PRAGMA foreign_keys = ON");
  const db = drizzle(cliente, { schema: esquema });
  await migrate(db, { migrationsFolder: MIGRACIONES });
  return db;
}
export type Base = Awaited<ReturnType<typeof abrirBase>>;
