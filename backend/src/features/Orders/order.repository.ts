import {prisma} from "../../database/prisma";
import type { CreateOrderBody } from "./order.schema";
import type { OrderEntity } from "./order.types";
import type { AgencyScope } from "../Auth/agencyScope.js";
import { PackageRepository } from "../Packages/package.repository.js";
import { generateTrackingCode } from "../Packages/package.service.js";

export class OrderRepository {
    constructor(
        private packageRepository: PackageRepository = new PackageRepository(),
    ) {}

    async findAll(scope?: AgencyScope): Promise<OrderEntity[]>{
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
                status: true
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
                status: true
            }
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

    async update(id: string, body: CreateOrderBody): Promise<OrderEntity>{
        return await prisma.orders.update({
            where: {id: id},
            data: {
                user_id: body.user_id,
                date_arrived: new Date(body.date_arrived),
                date_received: new Date(body.date_received),
                origin_agency_id: body.origin_agency_id,
                destination_agency_id: body.destination_agency_id,
                description: body.description,
                amount: body.amount,
            }
        });
    }

    async delete(id: string): Promise<void>{
        await prisma.orders.delete({
            where: {id: id}
        })
    }
}
