import { Router } from "express";
import { AgencyController } from "./agency.controller.js";
import { AgencyService } from "./agency.service.js";
import { AgencyRepository } from "./agency.repository.js";
import { CreateAgencySchema } from "./agency.schema.js";
import { validate } from "../../shared/validate.js";
import { requireAdmin, requireNetworkAdmin } from "../Auth/auth.middleware.js";

const router = Router();

const repository = new AgencyRepository();
const service = new AgencyService(repository);
const controller = new AgencyController(service);

router.use(requireAdmin);
// Lectura: cualquier personal (el directorio de agencias es dato de referencia).
router.get("/", controller.getAgencies);
router.get("/:id", controller.getAgencyById);
// Gestión de agencias: solo administrador de red (no subcuentas).
router.post(
  "/",
  requireNetworkAdmin,
  validate(CreateAgencySchema),
  controller.createAgency,
);
router.put("/:id", requireNetworkAdmin, controller.updateAgency);
router.put("/:id/theme", requireNetworkAdmin, controller.updateAgencyTheme);
router.put(
  "/:id/dashboard",
  requireNetworkAdmin,
  controller.updateAgencyDashboard,
);
router.delete("/:id", requireNetworkAdmin, controller.deleteAgency);

export const AgencyRoutes = router;
