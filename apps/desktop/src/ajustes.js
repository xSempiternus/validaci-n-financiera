const $ = (id) => document.getElementById(id);
async function pintar() {
  const a = await window.valida.leer();
  $("datos").textContent = a.datos;
  $("estado-clave").textContent = a.clave;
  $("remoto").checked = a.remoto;
  $("detalle").hidden = !a.remoto;
  $("token").textContent = a.token;
  $("urls").textContent = a.ips.map((ip) => `http://${ip}:${a.puerto}`).join(" · ") || "sin red";
  if (!a.cifrado) $("msg-clave").textContent = "Este sistema no ofrece cifrado: define ANTHROPIC_API_KEY en el entorno.";
}
$("guardar").onclick = async () => {
  const r = await window.valida.guardarClave($("clave").value);
  $("clave").value = "";
  $("msg-clave").textContent = r.ok ? "Clave guardada. Los agentes quedan habilitados." : r.error ?? "No se pudo guardar.";
  $("msg-clave").className = r.ok ? "ok" : "aviso";
  pintar();
};
$("borrar").onclick = async () => { await window.valida.guardarClave(""); pintar(); };
$("remoto").onchange = async (e) => { await window.valida.remoto(e.target.checked); pintar(); };
$("rotar").onclick = async () => { await window.valida.remoto(true, true); pintar(); };
$("abrir").onclick = () => window.valida.abrirDatos();
pintar();
