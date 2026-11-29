import { Router } from "express";
import { ConfigController } from "./config.controller.js";
import { ConfigRepository } from "./config.repository.js";
import { UpdateConfigSchema } from "./config.schema.js";
import { validate } from "../../shared/validate.js";
import { requireAdmin, requireNetworkAdmin } from "../Auth/auth.middleware.js";

const router = Router();

const repository = new ConfigRepository();
const controller = new ConfigController(repository);

router.use(requireAdmin);
// Lectura: cualquier personal (la app usa datos de empresa, tasa Bs, etc.).
router.get("/", controller.getConfig);
// Cambiar la configuración del sistema: solo administrador de red.
router.put(
  "/",
  requireNetworkAdmin,
  validate(UpdateConfigSchema),
  controller.updateConfig,
);

export const ConfigRoutes = router;
