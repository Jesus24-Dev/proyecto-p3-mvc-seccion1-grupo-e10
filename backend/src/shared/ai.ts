// Proveedor único de IA: Google Gemini (API REST, sin SDK). La clave se lee
// solo del entorno del servidor y nunca se registra ni se envía en la URL.

export const DEFAULT_GEMINI_MODEL = "gemini-3.1-flash-lite";
const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const TIMEOUT_MS = 20_000;

export class AiNotConfiguredError extends Error {
  constructor() {
    super(
      "La generación con IA no está configurada. Define GEMINI_API_KEY en el servidor.",
    );
    this.name = "AiNotConfiguredError";
  }
}

export class AiProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiProviderError";
  }
}

export type GenerateTextOptions = {
  system: string;
  prompt: string;
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
};

export async function generateText(options: GenerateTextOptions): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AiNotConfiguredError();
  }
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;

  const generationConfig: Record<string, unknown> = {
    temperature: options.temperature ?? 0.5,
  };
  if (options.maxTokens) generationConfig.maxOutputTokens = options.maxTokens;
  if (options.json) generationConfig.responseMimeType = "application/json";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: options.system }] },
        contents: [{ role: "user", parts: [{ text: options.prompt }] }],
        generationConfig,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new AiProviderError("El proveedor de IA tardó demasiado en responder.");
    }
    throw new AiProviderError("No se pudo contactar al proveedor de IA.");
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    throw new AiProviderError(
      `El proveedor de IA (Gemini) respondió con error (${response.status}).`,
    );
  }

  let payload: {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    throw new AiProviderError("El proveedor de IA devolvió una respuesta no válida.");
  }
  const text = payload.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? "")
    .join("")
    .trim();
  if (!text) {
    throw new AiProviderError("La IA no devolvió contenido utilizable.");
  }
  return text;
}
