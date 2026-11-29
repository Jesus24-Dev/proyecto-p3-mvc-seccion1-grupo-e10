import { automationRepo, engine, runRepo } from "./instance.js";
import { parseDefinition, triggerNode } from "./graph.js";

// Encuentra las automatizaciones ACTIVAS cuyo disparador coincide con el
// evento de dominio ocurrido.
async function activeAutomationsFor(triggerKind: string) {
  const all = await automationRepo.findAll();
  return all.filter((automation) => {
    if (!automation.is_active) {
      return false;
    }
    const def = parseDefinition(automation.definition);
    return triggerNode(def)?.data?.trigger === triggerKind;
  });
}

// Inscribe un contacto en todas las automatizaciones que escuchan el evento.
async function fireForContact(
  triggerKind: string,
  contactId: string | null,
  // Flujo que causó el evento (si lo causó un paso de un flujo). Ese flujo no
  // se reinscribe a sí mismo: ver fireTagAdded.
  originAutomationId?: string,
  matchesTrigger?: (data: Record<string, unknown>) => boolean,
): Promise<void> {
  const all = await activeAutomationsFor(triggerKind);
  const matches = all.filter((automation) => {
    if (originAutomationId && automation.id === originAutomationId) {
      return false;
    }
    if (!matchesTrigger) {
      return true;
    }
    const node = triggerNode(parseDefinition(automation.definition));
    return matchesTrigger((node?.data ?? {}) as Record<string, unknown>);
  });
  for (const automation of matches) {
    await engine.enroll({
      automationId: automation.id,
      contactId,
      trigger: triggerKind,
    });
  }
}

// Disparadores de dominio. Se invocan desde los controladores existentes
// (fire-and-forget: nunca deben romper la petición principal).

export function fireContactCreated(contactId: string): Promise<void> {
  return fireForContact("contact_created", contactId);
}

// Un flujo no puede reinscribir a un contacto por un evento que causó su
// propia ejecución. El guard findActiveRun no basta: la ejecución de B puede
// estar ya COMPLETED cuando llega su propio tag_added (el gancho es asíncrono)
// y se colaría una segunda ejecución. Por eso el evento lleva el flujo de
// origen y ese flujo lo ignora. Un tag_added externo, o causado por otro flujo,
// sí inscribe. Si el disparador define una etiqueta (data.tag), solo coincide
// esa etiqueta.
export function fireTagAdded(
  contactId: string,
  tag: string,
  originAutomationId?: string,
): Promise<void> {
  const applied = tag.trim().toLowerCase();
  return fireForContact("tag_added", contactId, originAutomationId, (data) => {
    const wanted = typeof data.tag === "string" ? data.tag.trim().toLowerCase() : "";
    return !wanted || wanted === applied;
  });
}

export async function firePackageDelivered(packageId: string): Promise<void> {
  const contactId = await runRepo.contactIdForPackage(packageId);
  await fireForContact("package_delivered", contactId);
}

export async function fireOrderCompleted(orderId: string): Promise<void> {
  const contactId = await runRepo.contactIdForOrder(orderId);
  await fireForContact("order_completed", contactId);
}

// Inscribe en las automatizaciones que escuchan "paquete cambió de etapa".
// Si el disparador fija una etapa (data.stageId), solo coincide esa etapa;
// si no, coincide cualquier cambio de etapa.
export async function fireStageChanged(
  packageId: string,
  stageId: string,
): Promise<void> {
  const contactId = await runRepo.contactIdForPackage(packageId);
  const all = await automationRepo.findAll();
  const matches = all.filter((automation) => {
    if (!automation.is_active) {
      return false;
    }
    const node = triggerNode(parseDefinition(automation.definition));
    if (node?.data?.trigger !== "package_stage_changed") {
      return false;
    }
    const target = (node.data as { stageId?: string }).stageId;
    return !target || target === stageId;
  });
  for (const automation of matches) {
    await engine.enroll({
      automationId: automation.id,
      contactId,
      trigger: "package_stage_changed",
    });
  }
}

// Envoltura segura para llamar desde los controladores sin await ni riesgo:
// registra el error y sigue.
export function safeFire(promise: Promise<void>, label: string): void {
  promise.catch((error) => {
    console.error(`[automations] disparador ${label} falló`, error);
  });
}
