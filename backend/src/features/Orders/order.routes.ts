import { Router } from "express";
import { OrderController } from "./order.controller.js";
import { OrderService } from "./order.service.js";
import { OrderRepository } from "./order.repository.js";
import { CreateOrderSchema, UpdateOrderSchema } from "./order.schema.js";
import { validate } from "../../shared/validate.js";
import { rejectControlCharsParam } from "../../shared/paramGuard.js";
import { requireAdmin } from "../Auth/auth.middleware.js";

const router = Router();

const repository = new OrderRepository();
const service = new OrderService(repository);
const controller = new OrderController(service);

router.use(requireAdmin);
router.param("id", rejectControlCharsParam);
router.get('/', controller.getOrders);
router.get('/:id', controller.getOrderById);
router.post('/', validate(CreateOrderSchema), controller.createOrder);
router.put('/:id', validate(UpdateOrderSchema), controller.updateOrder);
router.delete('/:id', controller.deleteOrder);
router.post('/:id/share', controller.shareOrder);
router.delete('/:id/share', controller.unshareOrder);

export const OrderRoutes = router;
