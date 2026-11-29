// Generación de texto con IA para el paso "ai_generate". Usa Gemini con la
// clave del servidor (GEMINI_API_KEY). Los ajustes antiguos del flujo
// (proveedor, modelo, ai_api_key) se ignoran: ya no se aceptan claves por flujo.

import {
  AiNotConfiguredError,
  generateText,
} from "../../../shared/ai.js";

/** Obsoleto: se conserva solo para no romper a quien aún lo pasa. */
export type AiSettings = {
  provider?: string | undefined;
  model?: string | undefined;
  apiKey?: string | undefined;
};

const SYSTEM_PROMPT =
  "Eres un asistente de Dr Logistics (empresa de logística y encomiendas). " +
  "Respondes en español, con un tono profesional y cálido, en un texto breve " +
  "listo para enviarse al cliente por correo. Devuelve únicamente el " +
  "texto pedido, sin comillas, sin encabezados ni explicaciones.";

export async function generateAiText(
  prompt: string,
  _settings?: AiSettings,
): Promise<string> {
  try {
    return await generateText({
      system: SYSTEM_PROMPT,
      prompt,
      maxTokens: 500,
      temperature: 0.6,
    });
  } catch (error) {
    if (error instanceof AiNotConfiguredError) {
      throw new Error(error.message);
    }
    throw error;
  }
}
