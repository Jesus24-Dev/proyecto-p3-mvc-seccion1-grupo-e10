import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AiNotConfiguredError,
  AiProviderError,
  generateText,
} from "../shared/ai.js";
import { AiService, AiServiceError } from "../features/AI/ai.service.js";
import { generateAiText } from "../features/Automations/engine/aiText.js";

function geminiOk(text: string) {
  return new Response(
    JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
    { status: 200 },
  );
}

describe("generateText (Gemini)", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    process.env.GEMINI_API_KEY = "test-key-123";
    delete process.env.GEMINI_MODEL;
  });
  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;
  });

  it("usa la URL, el modelo y la cabecera x-goog-api-key correctos", async () => {
    fetchMock.mockResolvedValue(geminiOk("hola"));
    const out = await generateText({ system: "sys", prompt: "hi", maxTokens: 50 });
    expect(out).toBe("hola");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent",
    );
    expect(String(url)).not.toContain("key=");
    expect(init.headers["x-goog-api-key"]).toBe("test-key-123");
    const body = JSON.parse(init.body);
    expect(body.systemInstruction.parts[0].text).toBe("sys");
    expect(body.contents[0].parts[0].text).toBe("hi");
    expect(body.generationConfig.maxOutputTokens).toBe(50);
    expect(body.generationConfig.responseMimeType).toBeUndefined();
  });

  it("respeta GEMINI_MODEL", async () => {
    process.env.GEMINI_MODEL = "gemini-x";
    fetchMock.mockResolvedValue(geminiOk("ok"));
    await generateText({ system: "s", prompt: "p" });
    expect(fetchMock.mock.calls[0]![0]).toContain("/models/gemini-x:generateContent");
  });

  it("pide JSON cuando json es true", async () => {
    fetchMock.mockResolvedValue(geminiOk("{}"));
    await generateText({ system: "s", prompt: "p", json: true });
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(body.generationConfig.responseMimeType).toBe("application/json");
  });

  it("sin clave lanza AiNotConfiguredError y no llama a la red", async () => {
    delete process.env.GEMINI_API_KEY;
    await expect(generateText({ system: "s", prompt: "p" })).rejects.toBeInstanceOf(
      AiNotConfiguredError,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("error del proveedor da un mensaje claro sin la clave", async () => {
    fetchMock.mockResolvedValue(new Response("boom", { status: 429 }));
    const error = await generateText({ system: "s", prompt: "p" }).catch((e) => e);
    expect(error).toBeInstanceOf(AiProviderError);
    expect(error.message).toContain("429");
    expect(error.message).not.toContain("test-key-123");
  });

  it("respuesta sin texto es un error claro", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ candidates: [] }), { status: 200 }));
    await expect(generateText({ system: "s", prompt: "p" })).rejects.toBeInstanceOf(
      AiProviderError,
    );
  });

  it("falla de red es AiProviderError", async () => {
    fetchMock.mockRejectedValue(new Error("down"));
    await expect(generateText({ system: "s", prompt: "p" })).rejects.toBeInstanceOf(
      AiProviderError,
    );
  });
});

describe("AiService y aiText sobre Gemini", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    process.env.GEMINI_API_KEY = "test-key-123";
  });
  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    delete process.env.GEMINI_API_KEY;
  });

  it("generateEmail devuelve subject y body", async () => {
    fetchMock.mockResolvedValue(geminiOk(JSON.stringify({ subject: "Hola", body: "<p>x</p>" })));
    await expect(new AiService().generateEmail("saludo")).resolves.toEqual({
      subject: "Hola",
      body: "<p>x</p>",
    });
  });

  it("sin clave el servicio responde 503 con el mensaje en español", async () => {
    delete process.env.GEMINI_API_KEY;
    const error = await new AiService().generateEmail("saludo").catch((e) => e);
    expect(error).toBeInstanceOf(AiServiceError);
    expect(error.statusCode).toBe(503);
    expect(error.message).toBe(
      "La generación con IA no está configurada. Define GEMINI_API_KEY en el servidor.",
    );
  });

  it("error del proveedor da 502", async () => {
    fetchMock.mockResolvedValue(new Response("x", { status: 500 }));
    const error = await new AiService().generateWorkflow("flujo").catch((e) => e);
    expect(error.statusCode).toBe(502);
  });

  it("generateAiText ignora ai_api_key guardada y usa la del servidor", async () => {
    fetchMock.mockResolvedValue(geminiOk(" texto "));
    const out = await generateAiText("p", { apiKey: "otra", provider: "openai" } as any);
    expect(out).toBe("texto");
    expect(fetchMock.mock.calls[0]![1].headers["x-goog-api-key"]).toBe("test-key-123");
  });
});
