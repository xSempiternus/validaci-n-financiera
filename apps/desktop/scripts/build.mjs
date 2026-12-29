// Arma la app de escritorio: bundle del proceso principal (motor incluido), recursos de solo lectura y empaquetado.
// Uso: node scripts/build.mjs [--dist] [--targets=linux|mac|win]
import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const app = join(aqui, "..");
const repo = join(app, "..", "..");
const st = join(app, "dist", "staging");
const sh = (c, cwd = repo) => execSync(c, { cwd, stdio: "inherit" });

rmSync(join(app, "dist"), { recursive: true, force: true });
mkdirSync(st, { recursive: true });

// 1. Interfaz
sh("pnpm --filter @vf/web build");

// 2. Proceso principal + motor en un solo archivo ESM (pdfjs-dist queda como dependencia real: usa su worker y fuentes).
const pdfjs = JSON.parse(readFileSync(join(repo, "node_modules", "pdfjs-dist", "package.json"), "utf8")).version;
await build({
  entryPoints: [join(app, "src", "main.ts")], outfile: join(st, "main.mjs"), bundle: true, platform: "node", format: "esm", target: "node22",
  external: ["electron", "pdfjs-dist", "pdfjs-dist/*"],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: "warning",
});
await build({ entryPoints: [join(app, "src", "preload.cts")], outfile: join(st, "preload.cjs"), bundle: true, platform: "node", format: "cjs", external: ["electron"], logLevel: "warning" });
cpSync(join(app, "src", "ajustes.html"), join(st, "ajustes.html"));
cpSync(join(app, "src", "ajustes.js"), join(st, "ajustes.js"));

// 3. Recursos de solo lectura (sin datos de clientes: solo dominios, normas públicas y el fixture ficticio).
const datos = join(st, "datos");
for (const d of ["dominios", "data/normas", "data/fixtures/iape-austral"]) cpSync(join(repo, d), join(datos, d), { recursive: true });
cpSync(join(repo, "apps", "web", "dist"), join(datos, "web"), { recursive: true });
// Dos revisiones del mismo IAPE ficticio (original y versión corregida) para que el seguimiento tenga con qué comparar.
for (const id of ["2026-12-21-iape-austral", "2026-12-29-iape-austral-v2"]) {
  const demo = join(datos, "data", "corridas-demo", id);
  mkdirSync(demo, { recursive: true });
  for (const f of ["corrida.json", "informe.md"]) if (existsSync(join(repo, "data", "corridas", id, f))) cpSync(join(repo, "data", "corridas", id, f), join(demo, f));
}
if (existsSync(join(repo, "data", "clientes")) && datos.includes("clientes")) throw new Error("no empaquetar data/clientes");

// 4. package.json de la app empaquetada
const version = JSON.parse(readFileSync(join(app, "package.json"), "utf8")).version;
writeFileSync(join(st, "package.json"), JSON.stringify({
  name: "valida", productName: "VALIDA", version, description: "Revisión experta de riesgo y cumplimiento", author: "VALIDA",
  main: "main.mjs", type: "module", desktopName: "valida.desktop", repository: "https://github.com/xSempiternus/validaci-n-financiera", dependencies: { "pdfjs-dist": pdfjs },
}, null, 1));
sh("npm install --omit=dev --no-audit --no-fund --loglevel=error", st);

if (process.argv.includes("--dist")) {
  const t = (process.argv.find((a) => a.startsWith("--targets=")) ?? "").slice(10) || "linux";
  const electron = JSON.parse(readFileSync(join(app, "node_modules", "electron", "package.json"), "utf8")).version;
  const conf = {
    appId: "cl.valida.escritorio", productName: "VALIDA", electronVersion: electron,
    directories: { app: st, output: join(app, "dist", "instaladores") },
    files: ["**/*", "!datos{,/**}"],
    extraResources: [{ from: join(st, "datos"), to: "datos" }],
    publish: null, generateUpdatesFilesForAllChannels: false,
    asar: true, asarUnpack: ["node_modules/pdfjs-dist/**"],
    icon: join(app, "recursos", "icono.png"),
    linux: { target: ["AppImage"], category: "Office", syncDesktopName: true },
    mac: { target: ["dmg"], category: "public.app-category.business" },
    win: { target: ["nsis"] },
    nsis: { oneClick: false, perMachine: false },
  };
  writeFileSync(join(app, "dist", "builder.json"), JSON.stringify(conf, null, 1));
  sh(`npx electron-builder --${t} --config dist/builder.json --publish never`, app);
}
console.log("listo:", st);
