import { prisma } from "../../database/prisma";
import { userSeedData } from "../../database/seeders/fixtures.js";
import {
  DEMO_CONTACT_DOMAIN,
  getDemoDataset,
} from "../../database/seeders/demo-data.js";

/**
 * Borra los datos de demostración previos (envíos, paquetes, eventos y pagos
 * de las cuentas fixture y de los contactos generados) para poder re-sembrar
 * sin choques de unicidad. No toca datos de otros usuarios.
 */
async function clearDemoData() {
  const owner = {
    OR: [
      { email: { in: userSeedData.map((u) => u.email) } },
      { email: { endsWith: DEMO_CONTACT_DOMAIN } },
    ],
  };
  const orderWhere = { user: owner };
  const packageWhere = { contact: { user: owner } };

  await prisma.transactions.deleteMany({
    where: {
      OR: [
        { contact: { user: owner } },
        { order: orderWhere },
        { package: packageWhere },
      ],
    },
  });
  // Paquetes ajenos que apuntaban a un envío demo: se desligan, no se borran.
  await prisma.packages.updateMany({
    where: { order: orderWhere, NOT: packageWhere },
    data: { order_id: null },
  });
  // Los eventos se eliminan en cascada con el paquete.
  await prisma.packages.deleteMany({ where: packageWhere });
  await prisma.orders.deleteMany({ where: orderWhere });
}

export async function seedOrders() {
  const { orders } = getDemoDataset();

  const [users, agencies] = await Promise.all([
    prisma.users.findMany({
      where: { email: { in: [...new Set(orders.map((o) => o.contactEmail))] } },
      select: { id: true, email: true },
    }),
    prisma.agencies.findMany({ select: { id: true, name: true } }),
  ]);
  const userByEmail = new Map(users.map((u) => [u.email, u.id]));
  const agencyByName = new Map(agencies.map((a) => [a.name, a.id]));

  await clearDemoData();

  const rows = orders.map((order) => {
    const userId = userByEmail.get(order.contactEmail);
    const originId = agencyByName.get(order.originAgencyName);
    const destinationId = agencyByName.get(order.destinationAgencyName);
    if (!userId || !originId || !destinationId) {
      throw new Error(
        `Cannot seed order ${order.description}: missing user or agency.`,
      );
    }
    return {
      id: order.id,
      user_id: userId,
      origin_agency_id: originId,
      destination_agency_id: destinationId,
      date_arrived: order.date_arrived,
      date_received: order.date_received,
      description: order.description,
      amount: order.amount,
      status: order.status,
    };
  });

  await prisma.orders.createMany({ data: rows });
  return rows;
}
