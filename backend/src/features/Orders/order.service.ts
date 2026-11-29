import { randomBytes } from "node:crypto";
import { Prisma } from "../../generated/prisma/client.js";
import { OrderRepository } from "./order.repository.js";
import type { CreateOrderBody, UpdateOrderBody } from "./order.schema.js";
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

  async updateOrder(id: string, body: UpdateOrderBody) {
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
