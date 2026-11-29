import type { Request, Response } from "express";
import { TagService, TagServiceError } from "./tags.service.js";
import type { TagResponse } from "./tags.types.js";
import type { ErrorResponse } from "../../shared/error.responses.types.js";
import type { CreateTagBody, UpdateTagBody } from "./tags.schema.js";
import { resolveAgencyScope, resolveWriteScope, scopeAllowsAgency } from "../Auth/agencyScope.js";

export class TagController {
  constructor(private tagService: TagService) {}

  public getTags = async (req: Request, res: Response<TagResponse[]>) => {
    const scope = await resolveAgencyScope(req);
    const tags = await this.tagService.getAllTags(scope);
    return res.status(200).json(tags);
  };

  public createTag = async (
    req: Request<{}, {}, CreateTagBody>,
    res: Response<TagResponse | ErrorResponse>,
  ) => {
    try {
      // La etiqueta debe crearse en una de las agencias del usuario.
      const scope = await resolveWriteScope(req);
      if (!scopeAllowsAgency(scope, req.body.agency_id)) {
        return res.status(403).json({ status: "error", message: "No tienes permiso para gestionar datos de esa agencia." });
      }
      const tag = await this.tagService.createTag(req.body);
      return res.status(201).json(tag);
    } catch (error) {
      if (error instanceof TagServiceError) {
        return res
          .status(error.statusCode)
          .json({ status: "error", message: error.message });
      }
      return res.status(400).json({
        status: "error",
        message: "No se pudo crear la etiqueta. Revisa los datos enviados.",
      });
    }
  };

  public updateTag = async (
    req: Request<{ id: string }, {}, UpdateTagBody>,
    res: Response<TagResponse | ErrorResponse>,
  ) => {
    try {
      const { id } = req.params;
      // La etiqueta debe pertenecer a una de las agencias del usuario.
      const scope = await resolveWriteScope(req);
      const existing = await this.tagService.getTagById(id);
      if (!scopeAllowsAgency(scope, existing?.agency_id)) {
        return res.status(403).json({ status: "error", message: "No tienes permiso para gestionar datos de esa agencia." });
      }
      const tag = await this.tagService.updateTag(id, req.body);
      return res.status(200).json(tag);
    } catch (error) {
      if (error instanceof TagServiceError) {
        return res
          .status(error.statusCode)
          .json({ status: "error", message: error.message });
      }
      return res.status(400).json({
        status: "error",
        message: "No se pudo actualizar la etiqueta.",
      });
    }
  };

  public deleteTag = async (
    req: Request<{ id: string }, {}>,
    res: Response<ErrorResponse>,
  ) => {
    try {
      const { id } = req.params;
      const scope = await resolveWriteScope(req);
      const existing = await this.tagService.getTagById(id);
      if (!scopeAllowsAgency(scope, existing?.agency_id)) {
        return res.status(403).json({ status: "error", message: "No tienes permiso para gestionar datos de esa agencia." });
      }
      await this.tagService.deleteTag(id);
      return res.status(204).json();
    } catch (error) {
      if (error instanceof TagServiceError) {
        return res
          .status(error.statusCode)
          .json({ status: "error", message: error.message });
      }
      return res.status(404).json({
        status: "error",
        message: "No se pudo eliminar: la etiqueta no existe o ya fue eliminada.",
      });
    }
  };
}
