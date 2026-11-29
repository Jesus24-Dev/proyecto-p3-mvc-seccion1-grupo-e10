import { Router } from "express";
import { MembershipController } from "./membership.controller.js";
import { MembershipService } from "./membership.service.js";
import { MembershipRepository } from "./membership.repository.js";
import {
  CreateMembershipSchema,
  UpdateMembershipSchema,
} from "./membership.schema.js";
import { validate } from "../../shared/validate.js";
import { requireAdmin, requireNetworkAdmin } from "../Auth/auth.middleware.js";

const router = Router();

const repository = new MembershipRepository();
const service = new MembershipService(repository);
const controller = new MembershipController(service);

router.use(requireAdmin);
// Lectura: cualquier personal (el selector de subcuenta usa las membresías).
router.get('/', controller.getMemberships);
// Gestión de accesos de personal a agencias: solo administrador de red.
router.post('/', requireNetworkAdmin, validate(CreateMembershipSchema), controller.createMembership);
router.put('/:id', requireNetworkAdmin, validate(UpdateMembershipSchema), controller.updateMembership);
router.delete('/:id', requireNetworkAdmin, controller.deleteMembership);

export const MembershipRoutes = router;
