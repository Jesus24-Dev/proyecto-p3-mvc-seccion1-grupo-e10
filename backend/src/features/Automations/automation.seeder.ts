import { prisma } from "../../database/prisma";
import { automationSeedData } from "../../database/seeders/fixtures.js";
import type { Prisma } from "../../generated/prisma/client";
import { defaultEmailTemplates } from "../EmailTemplates/emailTemplate.defaults.js";

// Aviso de entrega: usa el contenido de la plantilla "Paquete entregado".
const deliveredTemplate = defaultEmailTemplates.find(
  (template) => template.name === "Paquete entregado",
)!;
const extraAutomationSeedData = [
  {
    name: "Aviso de paquete entregado",
    description:
      "Cuando se entrega un paquete, envía al cliente el correo de confirmación y lo etiqueta.",
    is_active: true,
    definition: {
      nodes: [
        { id: "n1", type: "step", position: { x: 320, y: 40 }, data: { kind: "trigger", trigger: "package_delivered" } },
        { id: "n2", type: "step", position: { x: 320, y: 200 }, data: { kind: "send_email", email_mode: "custom", subject: deliveredTemplate.subject, body: deliveredTemplate.body } },
        { id: "n3", type: "step", position: { x: 320, y: 360 }, data: { kind: "add_tag", tag: "entregado" } },
      ],
      edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3" },
      ],
    },
  },
];

export async function seedAutomations() {
  const seededAutomations = [];

  for (const automation of [...automationSeedData, ...extraAutomationSeedData]) {
    const existing = await prisma.automations.findFirst({
      where: { name: automation.name },
      select: { id: true, name: true, definition: true },
    });

    // Solo se admite correo: si un flujo sembrado antes usaba mensajería
    // (WhatsApp/Instagram/Messenger), se reemplaza por la definición actual.
    if (
      existing &&
      /send_(whatsapp|instagram|messenger)/.test(JSON.stringify(existing.definition))
    ) {
      await prisma.automations.update({
        where: { id: existing.id },
        data: {
          description: automation.description,
          definition: automation.definition as Prisma.InputJsonValue,
        },
      });
    }

    // Create-only: si el flujo ya existe, se respeta tal cual (conserva las
    // posiciones y ediciones que el usuario haya guardado; no lo sobreescribe).
    const seededAutomation =
      existing ??
      (await prisma.automations.create({
        data: {
          name: automation.name,
          description: automation.description,
          is_active: automation.is_active,
          definition: automation.definition as Prisma.InputJsonValue,
        },
        select: { id: true, name: true },
      }));

    seededAutomations.push(seededAutomation);
  }

  return seededAutomations;
}
