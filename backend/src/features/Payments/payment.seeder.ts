import { prisma } from "../../database/prisma";
import { getDemoDataset } from "../../database/seeders/demo-data.js";

// Pagos de demostración (transferencia, pago móvil y efectivo; envío pagado y
// cobro destino) repartidos en los últimos 6 meses. Los pagos previos de los
// envíos demo ya los eliminó el seeder de envíos.
export async function seedPayments() {
  const { payments } = getDemoDataset();
  if (payments.length === 0) {
    return [];
  }

  const contacts = await prisma.users_information.findMany({
    where: { user: { email: { in: [...new Set(payments.map((p) => p.contactEmail))] } } },
    select: { id: true, user: { select: { email: true } } },
  });
  const contactByEmail = new Map(contacts.map((c) => [c.user.email, c.id]));

  const rows = payments.map((p) => {
    const contactId = contactByEmail.get(p.contactEmail);
    if (!contactId) {
      throw new Error(`Cannot seed payment ${p.reference}: missing contact ${p.contactEmail}.`);
    }
    return {
      reference: p.reference,
      bank: p.bank,
      amount: p.amount,
      status: p.status,
      method: p.method,
      kind: p.kind,
      paid_at: p.paid_at,
      validated_at: p.validated_at,
      note: p.note,
      created_at: p.paid_at,
      contact_id: contactId,
      order_id: p.orderId,
      package_id: p.packageId,
    };
  });

  await prisma.transactions.createMany({ data: rows });
  return rows;
}
