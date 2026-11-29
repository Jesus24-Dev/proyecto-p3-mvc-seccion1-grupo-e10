import { prisma } from "../../database/prisma";
import type { payment_status } from "../../generated/prisma/client.js";
import type { CreatePaymentBody } from "./payment.schema.js";
import type { AgencyScope } from "../Auth/agencyScope.js";

const paymentSelect = {
  id: true,
  reference: true,
  bank: true,
  amount: true,
  status: true,
  method: true,
  kind: true,
  paid_at: true,
  validated_at: true,
  note: true,
  created_at: true,
  deleted_at: true,
  contact_id: true,
  order_id: true,
  package_id: true,
  contact: { select: { id: true, first_name: true, last_name: true } },
  order: { select: { id: true, description: true } },
  package: { select: { id: true, tracking_code: true, description: true } },
} as const;

export class PaymentRepository {
  async findAll(scope?: AgencyScope) {
    return await prisma.transactions.findMany({
      where: {
        deleted_at: null,
        ...(scope && !scope.all
          ? { contact: { agency_id: { in: scope.ids } } }
          : {}),
      },
      select: paymentSelect,
      orderBy: { created_at: "desc" },
    });
  }

  async findById(id: string) {
    return await prisma.transactions.findUnique({
      where: { id },
      select: paymentSelect,
    });
  }

  // Agencia dueña de un contacto. `undefined` si el contacto no existe,
  // `null` si no tiene agencia asignada. Se usa para el alcance de escritura.
  async findContactAgencyId(
    contactId: string,
  ): Promise<string | null | undefined> {
    const contact = await prisma.users_information.findUnique({
      where: { id: contactId },
      select: { agency_id: true },
    });
    return contact?.agency_id;
  }

  // Estado de un contacto (agencia y papelera). `null` si no existe.
  async findContactState(contactId: string) {
    return await prisma.users_information.findUnique({
      where: { id: contactId },
      select: { agency_id: true, deleted_at: true },
    });
  }

  // Monto del envío y contactos de sus paquetes (envío → paquetes → contacto).
  async findOrderForBalance(orderId: string) {
    return await prisma.orders.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        amount: true,
        packages: { select: { contact_id: true } },
      },
    });
  }

  // Suma de los pagos APROBADOS (no eliminados) de un envío.
  async sumApprovedByOrder(orderId: string): Promise<number> {
    const result = await prisma.transactions.aggregate({
      where: { order_id: orderId, status: "APPROVED", deleted_at: null },
      _sum: { amount: true },
    });
    return result._sum.amount ?? 0;
  }

  // Agencia dueña del contacto de un pago (pago → contacto → agencia).
  async findAgencyIdByPaymentId(
    id: string,
  ): Promise<string | null | undefined> {
    const payment = await prisma.transactions.findUnique({
      where: { id },
      select: { contact: { select: { agency_id: true } } },
    });
    return payment?.contact?.agency_id;
  }

  async create(body: CreatePaymentBody) {
    // Efectivo: si no hay referencia, se genera una etiqueta legible.
    const reference =
      body.reference?.trim() ||
      (body.method === "CASH" ? `EFECTIVO-${Date.now()}` : "");
    // El "banco" solo aplica a transferencia/pago móvil.
    const bank =
      body.method === "CASH"
        ? "Efectivo"
        : body.bank?.trim() || "Banco";
    return await prisma.transactions.create({
      data: {
        reference,
        bank,
        amount: body.amount,
        method: body.method,
        kind: body.kind,
        paid_at: new Date(body.paid_at),
        note: body.note ?? "",
        contact_id: body.contact_id,
        order_id: body.order_id ? body.order_id : null,
        package_id: body.package_id ? body.package_id : null,
      },
      select: paymentSelect,
    });
  }

  async setStatus(id: string, status: payment_status, note: string) {
    return await prisma.transactions.update({
      where: { id },
      data: { status, note, validated_at: new Date() },
      select: paymentSelect,
    });
  }

  async delete(id: string) {
    await prisma.transactions.delete({ where: { id } });
  }
}
