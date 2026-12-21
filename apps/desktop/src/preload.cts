import { contextBridge, ipcRenderer } from "electron";
// Solo la ventana de ajustes usa este puente; la interfaz principal habla HTTP con el motor local.
contextBridge.exposeInMainWorld("valida", {
  leer: () => ipcRenderer.invoke("ajustes:leer"),
  guardarClave: (k: string) => ipcRenderer.invoke("ajustes:clave", k),
  remoto: (activo: boolean, nuevoToken = false) => ipcRenderer.invoke("ajustes:remoto", activo, nuevoToken),
  abrirDatos: () => ipcRenderer.invoke("ajustes:abrir-datos"),
});
