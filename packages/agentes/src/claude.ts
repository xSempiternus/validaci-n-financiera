import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { Llamador } from "./index.js";

/**
 * Llamador real vía Claude API (salidas estructuradas). El documento va en el system con cache_control:
 * se envía una vez por corrida y las llamadas siguientes lo leen de caché.
 * Solo se usa si el usuario configuró credenciales: los documentos de clientes van únicamente a un endpoint autorizado.
 */
export function llamadorClaude(cliente = new Anthropic()): Llamador {
  return async (p) => {
    const r = await cliente.messages.parse({
      model: p.modelo,
      max_tokens: 16000,
      output_config: { effort: p.rol === "especialista" ? "high" : "medium", format: zodOutputFormat(p.esquema as never) },
      system: [{ type: "text", text: p.sistema, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: p.tarea }],
    });
    if (r.stop_reason === "refusal") throw new Error("el modelo declinó la solicitud");
    if (r.stop_reason === "max_tokens") throw new Error("respuesta truncada (max_tokens)");
    if (r.parsed_output == null) throw new Error("respuesta sin JSON válido");
    return r.parsed_output;
  };
}

/** Hay credenciales para la Claude API en este equipo. */
export const hayCredenciales = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
