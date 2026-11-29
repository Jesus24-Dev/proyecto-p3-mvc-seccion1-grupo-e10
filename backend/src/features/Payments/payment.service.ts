import { Prisma } from "../../generated/prisma/client.js";
import { PaymentRepository } from "./payment.repository.js";
import type { CreatePaymentBody } from "./payment.schema.js";
import type { AgencyScope } from "../Auth/agencyScope.js";

export class PaymentServiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = "PaymentServiceError";
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export class PaymentService {
  constructor(private paymentRepository: PaymentRepository) {}

  async getAllPayments(scope?: AgencyScope) {
    return await this.paymentRepository.findAll(scope);
  }

  /** Agencia dueña de un contacto (para autorizar por alcance de escritura). */
  async getContactAgencyId(contactId: string) {
    return await this.paymentRepository.findContactAgencyId(contactId);
  }

  /** Agencia dueña del contacto de un pago (para el alcance de escritura). */
  async getPaymentAgencyId(id: string) {
    return await this.paymentRepository.findAgencyIdByPaymentId(id);
  }

  /** Saldo de un envío: monto − pagos aprobados (nunca negativo). */
  async getOrderBalance(orderId: string) {
    const order = await this.paymentRepository.findOrderForBalance(orderId);
    if (!order) {
      throw new PaymentServiceError("El envío no existe.", 404);
    }
    const paid = await this.paymentRepository.sumApprovedByOrder(orderId);
    return {
      order_id: order.id,
      amount: order.amount,
      paid,
      balance: Math.max(0, round2(order.amount - paid)),
    };
  }

  async createPayment(body: CreatePaymentBody) {
    const contact = await this.paymentRepository.findContactState(body.contact_id);
    if (!contact) {
      throw new PaymentServiceError("El cliente indicado no existe.", 400);
    }
    if (contact.deleted_at) {
      throw new PaymentServiceError(
        "El cliente está en la papelera; restáuralo antes de registrar pagos.",
        400,
      );
    }
    if (body.order_id) {
      const order = await this.paymentRepository.findOrderForBalance(body.order_id);
      if (!order) {
        throw new PaymentServiceError("El envío indicado no existe.", 400);
      }
      if (!order.packages.some((pkg) => pkg.contact_id === body.contact_id)) {
        throw new PaymentServiceError(
          "El envío no pertenece al cliente del pago.",
          400,
        );
      }
      const paid = await this.paymentRepository.sumApprovedByOrder(order.id);
      const balance = Math.max(0, round2(order.amount - paid));
      if (body.amount > balance + 0.005) {
        throw new PaymentServiceError(
          `El monto supera el saldo pendiente (USD ${balance.toFixed(2).replace(".", ",")}).`,
          400,
        );
      }
    }
    try {
      return await this.paymentRepository.create(body);
    } catch (e) {
      throw this.mapError(e);
    }
  }

  /**
   * Validación automática contra el banco (SIMULADA). En un sistema
   * real se consultaría la API bancaria por la referencia y se cotejaría monto
   * y fecha. Aquí aprobamos si la referencia parece válida y el monto es > 0.
   */
  async validatePayment(id: string) {
    const payment = await this.paymentRepository.findById(id);
    if (!payment) {
      throw new PaymentServiceError("El pago no existe.", 404);
    }
    this.assertPending(payment.status);

    // El efectivo no se valida contra el banco: se aprueba directo.
    if (payment.method === "CASH") {
      return await this.paymentRepository.setStatus(
        id,
        "APPROVED",
        "Pago en efectivo confirmado en caja.",
      );
    }

    const referenceFound = /\d{6,}/.test(payment.reference);
    const amountOk = payment.amount > 0;
    const approved = referenceFound && amountOk;

    const channel = payment.method === "MOBILE_PAYMENT" ? "Pago Móvil" : "Banco";
    return await this.paymentRepository.setStatus(
      id,
      approved ? "APPROVED" : "REJECTED",
      approved
        ? `Validado automáticamente con ${channel} (simulado).`
        : `${channel} no encontró la referencia o el monto no coincide (simulado).`,
    );
  }

  async rejectPayment(id: string) {
    const payment = await this.paymentRepository.findById(id);
    if (!payment) {
      throw new PaymentServiceError("El pago no existe.", 404);
    }
    this.assertPending(payment.status);
    return await this.paymentRepository.setStatus(
      id,
      "REJECTED",
      "Rechazado manualmente por un operador.",
    );
  }

  async deletePayment(id: string) {
    try {
      await this.paymentRepository.delete(id);
    } catch (e) {
      throw this.mapError(e);
    }
  }

  /** Solo un pago PENDING puede pasar a APPROVED o REJECTED. */
  private assertPending(status: string) {
    if (status === "APPROVED") {
      throw new PaymentServiceError("El pago ya fue aprobado.", 409);
    }
    if (status === "REJECTED") {
      throw new PaymentServiceError("El pago ya fue rechazado.", 409);
    }
  }

  private mapError(e: unknown): unknown {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === "P2003") {
        return new PaymentServiceError(
          "El cliente o el envío indicado no existe.",
          400,
        );
      }
      if (e.code === "P2001" || e.code === "P2025") {
        return new PaymentServiceError("El pago solicitado no existe.", 404);
      }
    }
    return e;
  }
}
