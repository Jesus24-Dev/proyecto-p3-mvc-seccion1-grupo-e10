import { prisma } from "../../database/prisma";
import {
  defaultEmailTemplates,
  LEGACY_SEED_BODIES,
} from "./emailTemplate.defaults.js";

// Siembra las plantillas transaccionales en cada agencia. No pisa ediciones:
// solo crea las que faltan y mejora las versiones de texto plano sin editar.
export async function seedEmailTemplates() {
  const agencies = await prisma.agencies.findMany({ select: { id: true } });
  if (agencies.length === 0) {
    throw new Error("Cannot seed email templates: no agencies found.");
  }

  const seeded = [];
  for (const agency of agencies) {
    for (const template of defaultEmailTemplates) {
      const existing = await prisma.email_templates.findFirst({
        where: { agency_id: agency.id, name: template.name },
        select: { id: true, name: true, body: true },
      });

      if (existing) {
        if (existing.body === LEGACY_SEED_BODIES[template.name]) {
          await prisma.email_templates.update({
            where: { id: existing.id },
            data: { subject: template.subject, body: template.body },
          });
        }
        seeded.push({ id: existing.id, name: existing.name });
        continue;
      }

      seeded.push(
        await prisma.email_templates.create({
          data: {
            name: template.name,
            subject: template.subject,
            body: template.body,
            agency_id: agency.id,
          },
          select: { id: true, name: true },
        }),
      );
    }
  }

  return seeded;
}
