import { Router } from "express";
import { PipelineStageController } from "./pipelineStage.controller.js";
import { PipelineStageRepository } from "./pipelineStage.repository.js";
import {
  CreateStageSchema,
  UpdateStageSchema,
  ReorderStagesSchema,
} from "./pipelineStage.schema.js";
import { validate } from "../../shared/validate.js";
import { requireAdmin, requireNetworkAdmin } from "../Auth/auth.middleware.js";

const router = Router();

const repository = new PipelineStageRepository();
const controller = new PipelineStageController(repository);

router.use(requireAdmin);
// Lectura: cualquier personal (el tablero y los paquetes necesitan las etapas).
router.get("/", controller.list);
// Editar el catálogo de etapas del pipeline: solo administrador de red.
router.post("/", requireNetworkAdmin, validate(CreateStageSchema), controller.create);
router.put("/reorder", requireNetworkAdmin, validate(ReorderStagesSchema), controller.reorder);
router.put("/:id", requireNetworkAdmin, validate(UpdateStageSchema), controller.update);
router.delete("/:id", requireNetworkAdmin, controller.remove);

export const PipelineStageRoutes = router;
