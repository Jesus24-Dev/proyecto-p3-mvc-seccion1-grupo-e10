import { Prisma } from "../../generated/prisma/client.js";
import { OrderRepository } from "./order.repository.js";
import type { CreateOrderBody, UpdateOrderBody } from "./order.schema.js";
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
}
