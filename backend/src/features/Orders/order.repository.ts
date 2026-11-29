import {prisma} from "../../database/prisma";
import type { CreateOrderBody, UpdateOrderBody } from "./order.schema";
import type { OrderEntity } from "./order.types";
import type { AgencyScope } from "../Auth/agencyScope.js";
import { PackageRepository } from "../Packages/package.repository.js";
import { generateTrackingCode } from "../Packages/package.service.js";

export class OrderRepository {
    constructor(
        private packageRepository: PackageRepository = new PackageRepository(),
    ) {}

    async findAll(scope?: AgencyScope){
        return await prisma.orders.findMany({
            // Acota a envíos cuya agencia de origen o destino esté en el alcance.
            where: scope && !scope.all ? { OR: [
                { origin_agency_id: { in: scope.ids } },
                { destination_agency_id: { in: scope.ids } },
            ] } : {},
            select: {
                id: true, 
                user_id: true, 
                date_arrived: true,
                date_received: true,
                origin_agency_id: true,
                destination_agency_id: true,
                description: true,
                amount: true,
                status: true,
                share_token: true,
                // Solo nombres de los destinatarios, para la columna "Cliente".
                packages: {
                    where: { deleted_at: null },
                    orderBy: { created_at: "asc" },
                    select: {
                        id: true,
                        contact: { select: { id: true, first_name: true, last_name: true } },
                    },
                },
            }
        });
    }

    async findById(id: string): Promise<OrderEntity | null>{
        return await prisma.orders.findUnique({
            where: {id: id},
            select: {
                id: true, 
                user_id: true, 
                date_arrived: true,
                date_received: true,
                origin_agency_id: true,
                destination_agency_id: true,
                description: true,
                amount: true,
                status: true,
                share_token: true
            }
        });
    }

    /** Hechos para decidir si un envío puede marcarse como entregado. */
    async findCompletionFacts(orderId: string) {
        const packages = await prisma.packages.findMany({
            where: { order_id: orderId, deleted_at: null },
            select: { id: true, status: true },
        });
        const transactions = await prisma.transactions.findMany({
            where: {
                deleted_at: null,
                OR: [{ order_id: orderId }, { package: { order_id: orderId } }],
            },
            select: { id: true, amount: true, status: true, method: true, kind: true, package_id: true },
        });
        return { packages, transactions };
    }

    async setShareToken(id: string, share_token: string | null): Promise<void>{
        await prisma.orders.update({ where: {id}, data: { share_token } });
    }

    /** Envío compartido para la vista pública: solo campos sin datos personales. */
    async findPublicByShareToken(token: string) {
        return await prisma.orders.findUnique({
            where: { share_token: token },
            select: {
                status: true,
                date_received: true,
                date_arrived: true,
                origin_agency: { select: { name: true, location: true } },
                destination_agency: { select: { name: true, location: true } },
                packages: {
                    where: { deleted_at: null },
                    orderBy: { created_at: "asc" },
                    select: {
                        tracking_code: true,
                        description: true,
                        status: true,
                        weight_kg: true,
                        image_urls: true,
                        events: {
                            orderBy: { created_at: "desc" },
                            take: 1,
                            select: {
                                status: true,
                                note: true,
                                created_at: true,
                                agency: { select: { name: true } },
                            },
                        },
                    },
                },
            },
        });
    }

    async create(body: CreateOrderBody): Promise<OrderEntity>{
        // El envío y sus paquetes se crean de forma atómica: si falla algún
        // paquete, no queda un envío huérfano sin encomiendas.
        return await prisma.$transaction(async (tx) => {
            const order = await tx.orders.create({
                data: {
                    user_id: body.user_id,
                    date_arrived: new Date(body.date_arrived),
                    date_received: new Date(body.date_received),
                    origin_agency_id: body.origin_agency_id,
                    destination_agency_id: body.destination_agency_id,
                    description: body.description,
                    amount: body.amount,
                    ...(body.status !== undefined && { status: body.status }),
                }
            });

            // Cada paquete reutiliza la lógica de rastreo/etapa/checkpoint del
            // repositorio de paquetes, dentro de esta misma transacción.
            for (const pkg of body.packages) {
                await this.packageRepository.createWithClient(
                    tx,
                    {
                        description: pkg.description,
                        weight_kg: pkg.weight_kg,
                        contact_id: pkg.contact_id,
                        dimensions: pkg.dimensions,
                        order_id: order.id,
                    },
                    generateTrackingCode(),
                );
            }

            return order;
        });
    }

    async update(id: string, body: UpdateOrderBody): Promise<OrderEntity>{
        // Solo se escriben los campos enviados (actualización parcial).
        const data = Object.fromEntries(
            Object.entries(body).filter(([, value]) => value !== undefined),
        );
        return await prisma.orders.update({
            where: {id: id},
            data,
        });
    }

    async delete(id: string): Promise<void>{
        await prisma.orders.delete({
            where: {id: id}
        })
    }
}
