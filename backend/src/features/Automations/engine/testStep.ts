import type { AutomationRunRepository } from "../automation.run.repository.js";
import { buildContext } from "./context.js";
import { executeNode, resolveEmailContent } from "./executors.js";
import { nodeById, parseDefinition } from "./graph.js";
import { renderEmailHtml } from "./providers.js";

export type StepTestResult = {
  result: "OK" | "ERROR" | "INFO";
  detail: string;
  preview?: { subject: string; html: string };
};

export class StepTestError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = "StepTestError";
  }
}

// "Probar este paso": ejecuta UN solo nodo, una vez, contra un contacto, con la
// definición guardada. No inscribe al contacto, no crea ejecución (run), no
// registra eventos y no sigue aristas ni dispara el encadenado tag_added.
// Los efectos del paso (correo, etiqueta, nota...) sí ocurren de verdad.
export async function testStep(
  rawDefinition: unknown,
  nodeId: string,
  contactId: string,
  repo: AutomationRunRepository,
): Promise<StepTestResult> {
  const def = parseDefinition(rawDefinition);
  const node = nodeById(def, nodeId);
  if (!node) {
    throw new StepTestError("El paso no existe en la versión guardada del flujo.", 404);
  }
  const kind = node.data.kind;
  if (kind === "trigger") {
    throw new StepTestError("Los disparadores no se prueban; usa Ejecutar", 400);
  }
  if (kind === "wait") {
    return { result: "INFO", detail: "La espera se omite en la prueba" };
  }

  const ctx = await buildContext(repo, contactId);
  const exec = await executeNode(node.data, ctx, repo, def.settings);
  const out: StepTestResult = { result: exec.result, detail: exec.detail };

  // Vista previa del correo con las variables de ESE contacto ya resueltas.
  if (kind === "send_email") {
    const content = await resolveEmailContent(node.data, ctx, repo);
    if (content.ok) {
      out.preview = {
        subject: content.subject.trim() || "(sin asunto)",
        html: await renderEmailHtml(content),
      };
    }
  }
  return out;
}
