import { Router } from "express";
import { UserController } from "./user.controller.js";
import { UserService } from "./user.service.js";
import { UserRepository } from "./user.repository.js";
import { CreateUserSchema, UpdateUserSchema } from "./user.schema.js";
import { validate } from "../../shared/validate.js";
import { requireAdmin, requireNetworkAdmin } from "../Auth/auth.middleware.js";

const router = Router();

const repository = new UserRepository();
const service = new UserService(repository);
const controller = new UserController(service);

router.use(requireAdmin);
// Lectura: cualquier personal (necesario p. ej. para elegir cliente en envíos).
router.get("/", controller.getUsers);
router.get("/:id", controller.getUserById);
// Gestión de cuentas (crear, editar, contraseña, rol, eliminar): solo red.
router.post(
  "/",
  requireNetworkAdmin,
  validate(CreateUserSchema),
  controller.createUser,
);
router.put(
  "/:id",
  requireNetworkAdmin,
  validate(UpdateUserSchema),
  controller.updateUser,
);
router.delete("/:id", requireNetworkAdmin, controller.deleteUser);

export const UserRoutes = router;
