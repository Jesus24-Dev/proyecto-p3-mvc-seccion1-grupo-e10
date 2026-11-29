import type { Request, Response } from "express";
import {
  EmailTemplateService,
  EmailTemplateServiceError,
} from "./emailTemplate.service.js";
import type { EmailTemplateResponse } from "./emailTemplate.types.js";
import type { ErrorResponse } from "../../shared/error.responses.types.js";
import type {
  CreateEmailTemplateBody,
  UpdateEmailTemplateBody,
} from "./emailTemplate.schema.js";
import { resolveAgencyScope, resolveWriteScope, scopeAllowsAgency } from "../Auth/agencyScope.js";

export class EmailTemplateController {
  constructor(private service: EmailTemplateService) {}

  public getTemplates = async (
    req: Request,
    res: Response<EmailTemplateResponse[]>,
  ) => {
    const scope = await resolveAgencyScope(req);
    const templates = await this.service.getAll(scope);
    return res.status(200).json(templates);
  };

  public createTemplate = async (
    req: Request<{}, {}, CreateEmailTemplateBody>,
    res: Response<EmailTemplateResponse | ErrorResponse>,
  ) => {
    try {
      // La plantilla debe crearse en una de las agencias del usuario.
      const scope = await resolveWriteScope(req);
      if (!scopeAllowsAgency(scope, req.body.agency_id)) {
        return res.status(403).json({ status: "error", message: "No tienes permiso para gestionar datos de esa agencia." });
      }
      const template = await this.service.create(req.body);
      return res.status(201).json(template);
    } catch (error) {
      if (error instanceof EmailTemplateServiceError) {
        return res
          .status(error.statusCode)
          .json({ status: "error", message: error.message });
      }
      return res.status(400).json({
        status: "error",
        message: "No se pudo crear la plantilla. Revisa los datos enviados.",
      });
    }
  };

  public updateTemplate = async (
    req: Request<{ id: string }, {}, UpdateEmailTemplateBody>,
    res: Response<EmailTemplateResponse | ErrorResponse>,
  ) => {
    try {
      const { id } = req.params;
      // La plantilla debe pertenecer a una de las agencias del usuario.
      const scope = await resolveWriteScope(req);
      const existing = await this.service.getById(id);
      if (!scopeAllowsAgency(scope, existing?.agency_id)) {
        return res.status(403).json({ status: "error", message: "No tienes permiso para gestionar datos de esa agencia." });
      }
      const template = await this.service.update(id, req.body);
      return res.status(200).json(template);
    } catch (error) {
      if (error instanceof EmailTemplateServiceError) {
        return res
          .status(error.statusCode)
          .json({ status: "error", message: error.message });
      }
      return res.status(400).json({
        status: "error",
        message: "No se pudo actualizar la plantilla.",
      });
    }
  };

  public deleteTemplate = async (
    req: Request<{ id: string }, {}>,
    res: Response<ErrorResponse>,
  ) => {
    try {
      const { id } = req.params;
      const scope = await resolveWriteScope(req);
      const existing = await this.service.getById(id);
      if (!scopeAllowsAgency(scope, existing?.agency_id)) {
        return res.status(403).json({ status: "error", message: "No tienes permiso para gestionar datos de esa agencia." });
      }
      await this.service.delete(id);
      return res.status(204).json();
    } catch (error) {
      if (error instanceof EmailTemplateServiceError) {
        return res
          .status(error.statusCode)
          .json({ status: "error", message: error.message });
      }
      return res.status(404).json({
        status: "error",
        message: "No se pudo eliminar la plantilla.",
      });
    }
  };
}
