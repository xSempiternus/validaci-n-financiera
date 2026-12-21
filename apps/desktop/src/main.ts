// VALIDA de escritorio: el mismo motor (API + interfaz) corriendo dentro de la app, local y privado.
// Opcional: «Acceso remoto» expone la PWA en la red (con token) para usarla desde el celular vía red privada (Tailscale/WireGuard).
import { app, BrowserWindow, Menu, dialog, ipcMain, safeStorage, session, shell } from "electron";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { crearApp } from "../../api/src/app.js";
import { llamadorClaude } from "@vf/agentes/claude";

const aqui = dirname(fileURLToPath(import.meta.url));
/** Recursos de solo lectura: dominios, normas, fixtures, interfaz compilada. */
const RAIZ = app.isPackaged ? join(process.resourcesPath, "datos") : join(aqui, "datos");
const DATOS = app.getPath("userData");
const CORRIDAS = join(DATOS, "corridas");
const AJUSTES = join(DATOS, "ajustes.json");

interface Ajustes { remoto: boolean; puerto: number; token: string; claveCifrada: string | null }
const leerAjustes = (): Ajustes => {
  const base: Ajustes = { remoto: false, puerto: 4747, token: randomBytes(24).toString("hex"), claveCifrada: null };
  try { return { ...base, ...JSON.parse(readFileSync(AJUSTES, "utf8")) }; } catch { return base; }
};
let ajustes = leerAjustes();
const guardar = () => writeFileSync(AJUSTES, JSON.stringify(ajustes, null, 1), { mode: 0o600 });

/** La clave de la Claude API se guarda cifrada con el llavero del sistema (safeStorage), nunca en texto plano. */
const clave = (): string | null => {
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY;
  if (!ajustes.claveCifrada || !safeStorage.isEncryptionAvailable()) return null;
  try { return safeStorage.decryptString(Buffer.from(ajustes.claveCifrada, "base64")); } catch { return null; }
};

let servidor: ReturnType<typeof crearApp> | null = null;
let urlLocal = "";
async function arrancar() {
  if (servidor) await servidor.close();
  const k = clave();
  servidor = crearApp({
    raiz: RAIZ, dirCorridas: CORRIDAS, dirWeb: join(RAIZ, "web"),
    // En modo remoto toda la API exige token, también para la ventana local (se le pasa por cookie).
    token: ajustes.remoto ? ajustes.token : null,
    llamador: k ? llamadorClaude(new Anthropic({ apiKey: k })) : null,
  });
  const host = ajustes.remoto ? "0.0.0.0" : "127.0.0.1";
  const dir = await servidor.listen({ host, port: ajustes.remoto ? ajustes.puerto : 0 });
  const puerto = Number(new URL(dir.replace("0.0.0.0", "127.0.0.1")).port);
  urlLocal = `http://127.0.0.1:${puerto}`;
  if (ajustes.remoto) await session.defaultSession.cookies.set({ url: urlLocal, name: "valida_token", value: ajustes.token, httpOnly: true, sameSite: "strict" });
}

function ips() {
  return Object.values(networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i!.address);
}

let ventana: BrowserWindow | null = null;
function crearVentana() {
  ventana = new BrowserWindow({
    width: 1440, height: 920, minWidth: 380, backgroundColor: "#07090d", title: "VALIDA",
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  // Solo navega dentro de la app; enlaces externos al navegador del sistema.
  ventana.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith("https://")) void shell.openExternal(url); return { action: "deny" }; });
  ventana.webContents.on("will-navigate", (e, url) => { if (!url.startsWith(urlLocal)) e.preventDefault(); });
  void ventana.loadURL(urlLocal);
}

function abrirAjustes() {
  const w = new BrowserWindow({
    width: 560, height: 680, parent: ventana ?? undefined, modal: !!ventana, title: "Ajustes · VALIDA", backgroundColor: "#07090d",
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, preload: join(aqui, "preload.cjs") },
  });
  w.setMenuBarVisibility(false);
  void w.loadFile(join(aqui, "ajustes.html"));
}

ipcMain.handle("ajustes:leer", () => ({
  remoto: ajustes.remoto, puerto: ajustes.puerto, token: ajustes.token, ips: ips(),
  clave: process.env.ANTHROPIC_API_KEY ? "variable de entorno" : ajustes.claveCifrada ? "guardada (cifrada)" : "no configurada",
  cifrado: safeStorage.isEncryptionAvailable(), datos: DATOS,
}));
ipcMain.handle("ajustes:clave", async (_e, k: unknown) => {
  if (typeof k !== "string") return { ok: false };
  if (!k.trim()) ajustes.claveCifrada = null;
  else {
    if (!safeStorage.isEncryptionAvailable()) return { ok: false, error: "El sistema no ofrece almacenamiento cifrado; usa la variable ANTHROPIC_API_KEY." };
    ajustes.claveCifrada = safeStorage.encryptString(k.trim()).toString("base64");
  }
  guardar(); await arrancar(); ventana?.loadURL(urlLocal);
  return { ok: true };
});
ipcMain.handle("ajustes:remoto", async (_e, activo: unknown, nuevoToken: unknown) => {
  ajustes.remoto = activo === true;
  if (nuevoToken === true) ajustes.token = randomBytes(24).toString("hex");
  guardar(); await arrancar(); ventana?.loadURL(urlLocal);
  return { ok: true };
});
ipcMain.handle("ajustes:abrir-datos", () => shell.openPath(DATOS));

app.whenReady().then(async () => {
  mkdirSync(CORRIDAS, { recursive: true });
  if (!existsSync(AJUSTES)) guardar();
  // Primera vez: copia la corrida de demostración (documento ficticio) para que el tutorial tenga material.
  const demo = join(RAIZ, "data", "corridas-demo");
  if (existsSync(demo) && !existsSync(join(DATOS, ".demo-copiada"))) { cpSync(demo, CORRIDAS, { recursive: true }); writeFileSync(join(DATOS, ".demo-copiada"), ""); }
  try { await arrancar(); }
  catch (e) { dialog.showErrorBox("VALIDA no pudo iniciar", String((e as Error).message)); app.quit(); return; }
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === "darwin" ? [{ role: "appMenu" as const }] : []),
    { label: "VALIDA", submenu: [
      { label: "Ajustes…", accelerator: "CmdOrCtrl+,", click: abrirAjustes },
      { label: "Abrir carpeta de datos", click: () => void shell.openPath(DATOS) },
      { type: "separator" }, { role: "reload" }, { role: "togglefullscreen" }, { type: "separator" }, { role: "quit" },
    ] },
    { role: "editMenu" },
    ...(app.isPackaged ? [] : [{ role: "viewMenu" as const }]),
  ]));
  crearVentana();
  app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) crearVentana(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
