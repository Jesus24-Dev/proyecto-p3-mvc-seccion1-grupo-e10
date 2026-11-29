import { randomBytes } from "node:crypto";
import { Prisma } from "../../generated/prisma/client.js";
import { OrderRepository } from "./order.repository.js";
import {
  DATES_MESSAGE,
  ORIGIN_DEST_MESSAGE,
  type CreateOrderBody,
  type UpdateOrderBody,
} from "./order.schema.js";
import type { OrderEntity } from "./order.types.js";
import type { PublicOrderResponse } from "./order.types.js";
import type { AgencyScope } from "../Auth/agencyScope.js";

export class OrderNotFoundError extends Error {
  constructor(id: string) {
    super(`No se encontró orden con ID ${id}`);
  }
}

// P2025: registro no existe (update/delete); P2001: no existe en un where.
function isNotFound(e: unknown) {
  return (
    e instanceof Prisma.PrismaClientKnownRequestError &&
    (e.code === "P2025" || e.code === "P2001")
  );
}

/** Error de regla de negocio: el controlador lo responde con `httpStatus`. */
export class OrderRuleError extends Error {
  constructor(
    message: string,
    public httpStatus: 400 | 409,
  ) {
    super(message);
  }
}

type OrderStatus = import("../../generated/prisma/client.js").$Enums.transfer_status;

// Etiquetas en español (las mismas que muestra la interfaz).
export const STATUS_LABELS: Record<OrderStatus, string> = {
  CREATED: "Registrado",
  PENDING_PAYMENT: "Pago pendiente",
  IN_REVIEW: "En revisión",
  PROCESSING: "En ruta",
  READY_FOR_PICKUP: "Disponible para retiro",
  COMPLETED: "Entregado",
  CANCELLED: "Cancelado",
  FAILED: "Fallido",
  REFUNDED: "Reembolsado",
};

// Tabla de transiciones permitidas. CANCELLED y REFUNDED son finales.
export const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  CREATED: ["PENDING_PAYMENT", "PROCESSING", "CANCELLED"],
  PENDING_PAYMENT: ["PROCESSING", "CANCELLED"],
  IN_REVIEW: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["READY_FOR_PICKUP", "COMPLETED", "FAILED", "CANCELLED"],
  READY_FOR_PICKUP: ["COMPLETED", "FAILED"],
  FAILED: ["PROCESSING", "CANCELLED", "REFUNDED"],
  COMPLETED: ["REFUNDED"],
  CANCELLED: [],
  REFUNDED: [],
};

export class OrderService {
  constructor(private orderRepository: OrderRepository) {}

  async getAllOrders(scope?: AgencyScope) {
    return await this.orderRepository.findAll(scope);
  }

  async getOrderById(id: string) {
    return await this.orderRepository.findById(id);
  }

  async createOrder(body: CreateOrderBody) {
    return await this.orderRepository.create(body);
  }

  /** Valida estado, agencias y fechas contra el envío actual. */
  private async assertUpdateRules(
    id: string,
    body: UpdateOrderBody,
    existing: OrderEntity,
  ) {
    const origin = body.origin_agency_id ?? existing.origin_agency_id;
    const destination = body.destination_agency_id ?? existing.destination_agency_id;
    if (origin === destination) {
      throw new OrderRuleError(ORIGIN_DEST_MESSAGE, 400);
    }
    const received = new Date(body.date_received ?? existing.date_received);
    const arrived = new Date(body.date_arrived ?? existing.date_arrived);
    if (arrived < received) throw new OrderRuleError(DATES_MESSAGE, 400);

    const next = body.status;
    if (next === undefined || next === existing.status) return;
    if (!ALLOWED_TRANSITIONS[existing.status].includes(next)) {
      throw new OrderRuleError(
        `No se puede cambiar el envío de "${STATUS_LABELS[existing.status]}" a "${STATUS_LABELS[next]}".`,
        409,
      );
    }
    if (next === "COMPLETED") {
      await this.assertCanComplete(id, body.amount ?? existing.amount);
    }
  }

  /** Entregado solo si todo llegó y el envío está pagado. */
  private async assertCanComplete(id: string, amount: number) {
    const { packages, transactions } = await this.orderRepository.findCompletionFacts(id);
    if (packages.length === 0 || packages.some((p) => p.status !== "DELIVERED")) {
      throw new OrderRuleError(
        "No se puede marcar como entregado: Faltan paquetes por entregar.",
        409,
      );
    }
    const paid = transactions
      .filter((t) => t.status === "APPROVED")
      .reduce((sum, t) => sum + t.amount, 0);
    const collectedPerPackage = packages.every((p) =>
      transactions.some(
        (t) =>
          t.package_id === p.id &&
          t.kind === "COLLECT" &&
          (t.status === "APPROVED" || t.method === "CASH"),
      ),
    );
    if (paid + 1e-9 < amount && !collectedPerPackage) {
      throw new OrderRuleError(
        "No se puede marcar como entregado: El envío no está pagado.",
        409,
      );
    }
  }

  async updateOrder(id: string, body: UpdateOrderBody, existing?: OrderEntity) {
    const current = existing ?? (await this.orderRepository.findById(id));
    if (!current) throw new OrderNotFoundError(id);
    await this.assertUpdateRules(id, body, current);
    try {
      return await this.orderRepository.update(id, body);
    } catch (e) {
      if (isNotFound(e)) throw new OrderNotFoundError(id);
      throw e;
    }
  }

  async deleteOrder(id: string) {
    try {
      await this.orderRepository.delete(id);
    } catch (e) {
      if (isNotFound(e)) throw new OrderNotFoundError(id);
      throw e;
    }
  }

  /** Devuelve el token existente o crea uno nuevo (idempotente). */
  async ensureShareToken(order: { id: string; share_token: string | null }) {
    if (order.share_token) return order.share_token;
    const token = randomBytes(16).toString("hex");
    await this.orderRepository.setShareToken(order.id, token);
    return token;
  }

  async revokeShareToken(id: string) {
    try {
      await this.orderRepository.setShareToken(id, null);
    } catch (e) {
      if (isNotFound(e)) throw new OrderNotFoundError(id);
      throw e;
    }
  }

  /** Vista pública por token: null si no existe o fue revocado. */
  async getPublicByToken(token: string): Promise<PublicOrderResponse | null> {
    const order = await this.orderRepository.findPublicByShareToken(token);
    if (!order) return null;
    return {
      status: order.status,
      date_received: order.date_received,
      date_arrived: order.date_arrived,
      origin: order.origin_agency,
      destination: order.destination_agency,
      packages: order.packages.map((pkg) => {
        const last = pkg.events[0];
        return {
          tracking_code: pkg.tracking_code,
          description: pkg.description,
          status: pkg.status,
          weight_kg: pkg.weight_kg,
          image_url: pkg.image_urls[0] ?? null,
          last_event: last
            ? {
                status: last.status,
                note: last.note,
                created_at: last.created_at,
                agency_name: last.agency?.name ?? null,
              }
            : null,
        };
      }),
    };
  }
}
