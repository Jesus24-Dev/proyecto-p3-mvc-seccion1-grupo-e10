import { Router } from "express";
import { AuditController } from "./audit.controller.js";
import { AuditRepository } from "./audit.repository.js";
import { requireAdmin, requireNetworkAdmin } from "../Auth/auth.middleware.js";

const router = Router();

const repository = new AuditRepository();
const controller = new AuditController(repository);

// La auditoría es un registro global: solo administrador de red.
router.use(requireAdmin, requireNetworkAdmin);
router.get("/", controller.getAuditLogs);

export const AuditRoutes = router;
