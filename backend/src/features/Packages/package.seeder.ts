import { prisma } from "../../database/prisma";
import { getDemoDataset } from "../../database/seeders/demo-data.js";

// Fotos de demostración (frontend/public/demo-packages), por descripción.
const DEMO_PHOTOS: Array<[RegExp, string[]]> = [
  [/licuadora/i, ["electrodomestico"]],
  [/documentos/i, ["documentos"]],
  [/repuestos de moto/i, ["repuestos-motor", "caja-carton"]],
  [/juguetes/i, ["juguetes"]],
  [/taladro/i, ["taladro"]],
  [/resmas/i, ["resmas-papel"]],
  [/medicinas/i, ["caja-carton"]],
  [/repuestos electr/i, ["laptop", "telefono"]],
  [/ropa y calzado/i, ["ropa", "zapatillas"]],
  [/tel[eé]fono|celular/i, ["telefono"]],
  [/laptop|port[aá]til/i, ["laptop"]],
  [/zapatillas/i, ["zapatillas"]],
  [/ropa/i, ["ropa"]],
  [/electrodom[eé]stico|freidora|microondas/i, ["electrodomestico"]],
];

function demoPhotosFor(description: string): string[] {
  const match = DEMO_PHOTOS.find(([pattern]) => pattern.test(description));
  return (match?.[1] ?? ["caja-carton"]).map((slug) => `/demo-packages/${slug}.jpg`);
}

export async function seedPackages() {
  const { packages, events } = getDemoDataset();

  const contactEmails = [...new Set(packages.map((p) => p.contactEmail))];
  const [contacts, agencies, stages] = await Promise.all([
    prisma.users_information.findMany({
      where: { user: { email: { in: contactEmails } } },
      select: { id: true, user: { select: { email: true } } },
    }),
    prisma.agencies.findMany({ select: { id: true, name: true } }),
    prisma.pipeline_stages.findMany({
      where: { is_system: true },
      select: { id: true, status: true },
    }),
  ]);
  const contactByEmail = new Map(contacts.map((c) => [c.user.email, c.id]));
  const agencyByName = new Map(agencies.map((a) => [a.name, a.id]));
  const stageByStatus = new Map(stages.map((s) => [s.status, s.id]));

  const packageRows = packages.map((p) => {
    const contactId = contactByEmail.get(p.contactEmail);
    if (!contactId) {
      throw new Error(
        `Cannot seed package ${p.tracking_code}: missing contact for ${p.contactEmail}.`,
      );
    }
    return {
      id: p.id,
      tracking_code: p.tracking_code,
      description: p.description,
      weight_kg: p.weight_kg,
      dimensions: p.dimensions,
      status: p.status,
      image_urls: demoPhotosFor(p.description),
      created_at: p.created_at,
      contact_id: contactId,
      order_id: p.orderId,
      // Si las etapas aún no existen, el seeder de etapas rellena stage_id.
      stage_id: stageByStatus.get(p.status) ?? null,
    };
  });

  const eventRows = events.map((e) => {
    const agencyId = agencyByName.get(e.agencyName);
    if (!agencyId) {
      throw new Error(`Cannot seed package event: missing agency ${e.agencyName}.`);
    }
    return {
      package_id: e.packageId,
      status: e.status,
      note: e.note,
      agency_id: agencyId,
      created_at: e.created_at,
    };
  });

  // Los paquetes/eventos previos ya los limpió el seeder de envíos.
  await prisma.packages.createMany({ data: packageRows });
  await prisma.package_events.createMany({ data: eventRows });

  return packageRows;
}
