import { Prisma } from "../../generated/prisma/client.js";
import { AgencyRepository } from "./agency.repository.js";
import type { CreateAgencyBody } from "./agency.schema.js";
import type { AgencyScope } from "../Auth/agencyScope.js";

export class AgencyServiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = "AgencyServiceError";
  }
}

export class AgencyService {
  constructor(private agencyRepository: AgencyRepository) {}

  async getAllAgencies(scope?: AgencyScope) {
    return await this.agencyRepository.findAll(scope);
  }

  async getAgencyById(id: string) {
    return await this.agencyRepository.findById(id);
  }

  async createAgency(body: CreateAgencyBody) {
    return await this.agencyRepository.create(body);
  }

  async updateAgency(id: string, body: CreateAgencyBody) {
    try {
      return await this.agencyRepository.update(id, body);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === "P2001") {
          throw new Error(`No se encontró agencia con ID ${id}`);
        }
      }
      throw e;
    }
  }

  async deleteAgency(id: string) {
    try {
      await this.agencyRepository.delete(id);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === "P2001" || e.code === "P2025") {
          throw new AgencyServiceError(
            "No se pudo eliminar: la agencia no existe o ya fue eliminada.",
            404,
          );
        }
        if (e.code === "P2003") {
          throw new AgencyServiceError(
            "La agencia tiene envíos o contactos asociados; desactívala en lugar de eliminarla.",
            409,
          );
        }
      }
      throw e;
    }
  }

  async updateAgencyTheme(id: string, theme: unknown) {
    return await this.agencyRepository.updateTheme(id, theme);
  }

  async updateAgencyDashboard(id: string, layout: unknown) {
    return await this.agencyRepository.updateDashboard(id, layout);
  }
}
