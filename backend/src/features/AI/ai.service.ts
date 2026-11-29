import {
  AiNotConfiguredError,
  AiProviderError,
  generateText,
} from "../../shared/ai.js";
import {
  enabledMessagingKinds,
  type MessagingStepKind,
} from "../Automations/engine/channels.js";

export class AiServiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = "AiServiceError";
  }
}

// Tipos de paso válidos que la IA puede proponer (sin ramificación por ahora).
// Los pasos de mensajería distintos del correo solo se ofrecen si su canal está
// habilitado (ENABLED_CHANNELS en ../Automations/engine/channels.ts).
// Disparadores que el motor sabe atender (ver Automations/engine/domainEvents.ts).
const ALLOWED_TRIGGERS = [
  "contact_created",
  "package_delivered",
  "order_completed",
  "package_stage_changed",
  "tag_added",
  "manual",
] as const;

const ALLOWED_STEP_KINDS: readonly AllowedKind[] = [
  "wait",
  "send_email",
  ...enabledMessagingKinds(),
  "add_tag",
  "send_webhook",
];
type AllowedKind =
  | "wait"
  | "send_email"
  | MessagingStepKind
  | "add_tag"
  | "send_webhook";

const TRIGGER_EVENTS = [
  "contact_created",
  "tag_added",
  "package_delivered",
  "order_completed",
  "webhook_received",
];

/**
 * Llama a Gemini pidiendo salida JSON. Traduce los errores del proveedor a
 * AiServiceError (503 si falta la clave, 502 si el proveedor falla).
 */
async function callModel(system: string, user: string): Promise<string> {
  try {
    return await generateText({ system, prompt: user, json: true, temperature: 0.5 });
  } catch (error) {
    if (error instanceof AiNotConfiguredError) {
      throw new AiServiceError(error.message, 503);
    }
    if (error instanceof AiProviderError) {
      throw new AiServiceError(error.message, 502);
    }
    throw error;
  }
}

function parseJson<T>(raw: string): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new AiServiceError("La IA devolvió una respuesta no válida.", 502);
  }
}

export class AiService {
  /** Genera asunto + cuerpo de un correo a partir de una descripción. */
  async generateEmail(prompt: string): Promise<{ subject: string; body: string }> {
    const system = [
      "Eres un asistente que redacta correos para una empresa de logística (Dr Logistics).",
      "Devuelve SOLO un objeto JSON con las claves: subject (string) y body (string).",
      "El body debe ser HTML simple y limpio: usa <p>, <strong>, <em>, <ul>/<li>, <a href>, <h2> cuando aporten. Sin <html>, <head>, <style> ni CSS en línea.",
      "Escribe en español, tono profesional y cálido.",
      "Puedes usar variables entre dobles llaves cuando aplique: {{nombre}}, {{apellido}}, {{tracking}}, {{agencia}}, {{estado_paquete}}.",
      "No incluyas explicaciones, solo el JSON.",
    ].join(" ");
    const raw = await callModel(system, prompt);
    const parsed = parseJson<{ subject?: string; body?: string }>(raw);
    return {
      subject: (parsed.subject ?? "").toString(),
      body: (parsed.body ?? "").toString(),
    };
  }

  /**
   * Genera una automatización lineal (disparador + pasos) a partir de una
   * descripción. Normaliza la salida a la forma del editor (nodes + edges).
   */
  async generateWorkflow(prompt: string): Promise<{
    name: string;
    definition: {
      nodes: Array<{ id: string; type: "step"; position: { x: number; y: number }; data: Record<string, unknown> }>;
      edges: Array<{ id: string; source: string; target: string }>;
    };
  }> {
    const system = [
      "Eres un asistente que diseña automatizaciones para Dr Logistics (logística).",
      "Devuelve SOLO un objeto JSON con: name (string), trigger (string) y steps (array).",
      "trigger es el evento que inicia el flujo; elige UNO de: " +
        "contact_created (se registra un contacto), package_delivered (un paquete se entrega), " +
        "order_completed (un envío se completa), package_stage_changed (un paquete cambia de etapa), " +
        "tag_added (se agrega una etiqueta al contacto), manual (se ejecuta a mano).",
      "Cada step es un objeto con 'kind' y sus campos. Tipos permitidos y campos:",
      "- wait: { amount:number, unit:'minutes'|'hours'|'days' }",
      "- send_email: { subject:string, body:string }",
      ...enabledMessagingKinds().map((kind) => `- ${kind}: { message:string }`),
      "- add_tag: { tag:string }",
      "- send_webhook: { url:string, method:'POST'|'GET' }",
      "La secuencia es LINEAL (sin ramificaciones). No incluyas el disparador dentro de steps.",
      "Usa variables entre dobles llaves cuando aplique: {{nombre}}, {{tracking}}.",
      "Máximo 6 pasos. Responde en español. Solo el JSON.",
    ].join(" ");
    const raw = await callModel(system, prompt);
    const parsed = parseJson<{
      name?: string;
      trigger?: string;
      steps?: Array<Record<string, unknown>>;
    }>(raw);
    // El modelo elige el disparador; si devuelve uno desconocido, se usa
    // "contacto creado" como valor seguro.
    const trigger = (ALLOWED_TRIGGERS as readonly string[]).includes(
      String(parsed.trigger),
    )
      ? String(parsed.trigger)
      : "contact_created";

    const steps = Array.isArray(parsed.steps) ? parsed.steps.slice(0, 6) : [];
    // Nodo disparador siempre primero.
    const nodes: Array<{
      id: string;
      type: "step";
      position: { x: number; y: number };
      data: Record<string, unknown>;
    }> = [
      {
        id: "n0",
        type: "step",
        position: { x: 320, y: 40 },
        data: { kind: "trigger", trigger },
      },
    ];

    let y = 200;
    for (const step of steps) {
      const kind = String(step.kind);
      if (!ALLOWED_STEP_KINDS.includes(kind as AllowedKind)) {
        continue;
      }
      nodes.push({
        id: `n${nodes.length}`,
        type: "step",
        position: { x: 320, y },
        data: normalizeStep(kind as AllowedKind, step),
      });
      y += 160;
    }

    // Encadena los nodos linealmente.
    const edges: Array<{ id: string; source: string; target: string }> = [];
    for (let index = 0; index < nodes.length - 1; index++) {
      edges.push({
        id: `e${index}`,
        source: nodes[index]!.id,
        target: nodes[index + 1]!.id,
      });
    }

    return {
      name: (parsed.name ?? "Automatización con IA").toString(),
      definition: { nodes, edges },
    };
  }
}

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

// Coacciona los campos de cada tipo de paso a valores seguros.
function normalizeStep(
  kind: AllowedKind,
  step: Record<string, unknown>,
): Record<string, unknown> {
  switch (kind) {
    case "wait": {
      const amount = Number(step.amount);
      const unit = ["minutes", "hours", "days"].includes(String(step.unit))
        ? String(step.unit)
        : "days";
      return {
        kind,
        amount: Number.isFinite(amount) && amount > 0 ? amount : 1,
        unit,
      };
    }
    case "send_email":
      return {
        kind,
        email_mode: "custom",
        subject: str(step.subject),
        body: str(step.body),
      };
    case "send_whatsapp":
    case "send_instagram":
    case "send_messenger":
      return { kind, message: str(step.message) };
    case "add_tag":
      return { kind, tag: str(step.tag) };
    case "send_webhook":
      return {
        kind,
        url: str(step.url),
        method: String(step.method) === "GET" ? "GET" : "POST",
      };
  }
}
