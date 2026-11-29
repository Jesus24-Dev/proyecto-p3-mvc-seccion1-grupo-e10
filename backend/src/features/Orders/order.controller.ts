import type {Request, Response} from 'express';
import { OrderService, OrderNotFoundError, OrderRuleError } from './order.service';
import type { OrderResponse, ShareLinkResponse } from './order.types';
import type { ErrorResponse } from '../../shared/error.responses.types';
import type { CreateOrderBody, UpdateOrderBody } from './order.schema';
import { fireOrderCompleted, safeFire } from '../Automations/engine/index.js';
import { recordAudit } from '../Audit/audit.helper.js';
import { resolveAgencyScope, resolveWriteScope, scopeAllowsAnyAgency } from '../Auth/agencyScope.js';

export class OrderController {
    constructor (private orderService: OrderService){}

    public getOrders = async (req: Request, res: Response<OrderResponse[]>) => {
        const scope = await resolveAgencyScope(req);
        const orders = await this.orderService.getAllOrders(scope);
        return res.status(200).json(orders);
    }

    public getOrderById = async(req: Request<{id: string}>, res: Response<OrderResponse | ErrorResponse>) => {
        const {id} = req.params;
        const order = await this.orderService.getOrderById(id);
        // Fuera de alcance responde 404 (no revela que la orden existe).
        const scope = order ? await resolveWriteScope(req) : null;
        const inScope = order && scope && scopeAllowsAnyAgency(scope, [order.origin_agency_id, order.destination_agency_id]);

        if(order && inScope){
            return res.status(200).json(order);
        } else {
            return res.status(404).json({"status": "error", "message": "La orden solicitada no existe."})
        }       
    }

    public createOrder = async (req: Request<{}, {}, CreateOrderBody>, res: Response<OrderResponse | ErrorResponse>) => {
        const body = req.body
        // El usuario solo puede crear envíos que toquen una de sus agencias.
        const scope = await resolveWriteScope(req);
        if (!scopeAllowsAnyAgency(scope, [body.origin_agency_id, body.destination_agency_id])) {
            return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
        }
        try {
            const order = await this.orderService.createOrder({
                user_id: body.user_id,
                date_arrived: body.date_arrived,
                date_received: body.date_received,
                origin_agency_id: body.origin_agency_id,
                destination_agency_id: body.destination_agency_id,
                description: body.description,
                amount: body.amount,
                status: body.status,
                packages: body.packages,
            });
            await recordAudit(req, {
                action: "order.create",
                entity: "order",
                entity_id: order.id,
                detail: `Creó la orden ${order.id}`,
                agency_id: body.origin_agency_id,
            });
            return res.status(201).json(order);
        } catch (error){
            return res.status(400).json({"status": "error", "message": error instanceof Error ? error.message : "No se pudo crear la orden. Revisa los datos enviados."})
        }
    }

    public updateOrder = async (req: Request<{id: string}, {}, UpdateOrderBody>, res: Response<OrderResponse | ErrorResponse>) => {
        try {
            const {id} = req.params;
            const existing = await this.orderService.getOrderById(id);
            if (!existing) {
                return res.status(404).json({"status": "error", "message": "La orden solicitada no existe."})
            }
            // El envío actual debe tocar una de las agencias del usuario...
            const scope = await resolveWriteScope(req);
            if (!scopeAllowsAnyAgency(scope, [existing.origin_agency_id, existing.destination_agency_id])) {
                return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
            }
            // ...y si se reasigna origen/destino, el nuevo par también.
            const body = req.body;
            if (body.origin_agency_id || body.destination_agency_id) {
                const nextOrigin = body.origin_agency_id ?? existing.origin_agency_id;
                const nextDestination = body.destination_agency_id ?? existing.destination_agency_id;
                if (!scopeAllowsAnyAgency(scope, [nextOrigin, nextDestination])) {
                    return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
                }
            }
            const order = await this.orderService.updateOrder(id, req.body, existing);
            // Dispara las automatizaciones solo si el estado realmente cambia a COMPLETED.
            if (req.body.status === "COMPLETED" && existing.status !== "COMPLETED") {
                safeFire(fireOrderCompleted(id), "order_completed");
            }
            await recordAudit(req, {
                action: "order.update",
                entity: "order",
                entity_id: id,
                detail: `Actualizó la orden ${id}`,
                agency_id: existing.origin_agency_id,
            });
            return res.status(200).json(order);
        } catch (error){
            if (error instanceof OrderNotFoundError) {
                return res.status(404).json({"status": "error", "message": "La orden solicitada no existe."})
            }
            if (error instanceof OrderRuleError) {
                return res.status(error.httpStatus).json({"status": "error", "message": error.message})
            }
            return res.status(500).json({"status": "error", "message": "No se pudo actualizar la orden."})
        }
    }
    
    public deleteOrder = async (req: Request<{id: string}, {}>, res: Response<ErrorResponse>) => {
        try {
            const {id} = req.params;
            const existing = await this.orderService.getOrderById(id);
            if (!existing) {
                return res.status(404).json({"status": "error", "message": "La orden solicitada no existe."})
            }
            const scope = await resolveWriteScope(req);
            if (!scopeAllowsAnyAgency(scope, [existing.origin_agency_id, existing.destination_agency_id])) {
                return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
            }
            await this.orderService.deleteOrder(id);
            await recordAudit(req, {
                action: "order.delete",
                entity: "order",
                entity_id: id,
                detail: `Eliminó la orden ${id}`,
                agency_id: existing.origin_agency_id,
            });
            return res.status(204).json();
        } catch (error){
            if (error instanceof OrderNotFoundError) {
                return res.status(404).json({"status": "error", "message": "La orden solicitada no existe."})
            }
            return res.status(500).json({"status": "error", "message": "No se pudo eliminar la orden."})
        }
    }

    // Carga el envío y valida el alcance de escritura. Devuelve null si ya respondió.
    private async loadWritableOrder(req: Request<{id: string}>, res: Response<any>) {
        const existing = await this.orderService.getOrderById(req.params.id);
        if (!existing) {
            res.status(404).json({"status": "error", "message": "La orden solicitada no existe."});
            return null;
        }
        const scope = await resolveWriteScope(req);
        if (!scopeAllowsAnyAgency(scope, [existing.origin_agency_id, existing.destination_agency_id])) {
            res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."});
            return null;
        }
        return existing;
    }

    public shareOrder = async (req: Request<{id: string}>, res: Response<ShareLinkResponse | ErrorResponse>) => {
        try {
            const existing = await this.loadWritableOrder(req, res);
            if (!existing) return;
            const created = !existing.share_token;
            const share_token = await this.orderService.ensureShareToken(existing);
            if (created) {
                await recordAudit(req, {
                    action: "order.share",
                    entity: "order",
                    entity_id: existing.id,
                    detail: `Compartió la orden ${existing.id} con un enlace público`,
                    agency_id: existing.origin_agency_id,
                });
            }
            return res.status(200).json({ share_token, url_path: `/envio/${share_token}` });
        } catch (error) {
            return res.status(500).json({"status": "error", "message": "No se pudo generar el enlace."})
        }
    }

    public unshareOrder = async (req: Request<{id: string}>, res: Response<ErrorResponse>) => {
        try {
            const existing = await this.loadWritableOrder(req, res);
            if (!existing) return;
            await this.orderService.revokeShareToken(existing.id);
            await recordAudit(req, {
                action: "order.unshare",
                entity: "order",
                entity_id: existing.id,
                detail: `Revocó el enlace público de la orden ${existing.id}`,
                agency_id: existing.origin_agency_id,
            });
            return res.status(204).json();
        } catch (error) {
            if (error instanceof OrderNotFoundError) {
                return res.status(404).json({"status": "error", "message": "La orden solicitada no existe."})
            }
            return res.status(500).json({"status": "error", "message": "No se pudo revocar el enlace."})
        }
    }
}
