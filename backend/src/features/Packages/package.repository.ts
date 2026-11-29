import { prisma } from "../../database/prisma";
import type {
  package_status as PackageStatus,
  Prisma,
} from "../../generated/prisma/client";
import type { CreatePackageBody } from "./package.schema";
import type { PackageEntity } from "./package.types";
import type { AgencyScope } from "../Auth/agencyScope.js";

const packageSelect = {
  id: true,
  tracking_code: true,
  description: true,
  weight_kg: true,
  dimensions: true,
  status: true,
  image_urls: true,
  created_at: true,
  contact_id: true,
  order_id: true,
  stage_id: true,
  deleted_at: true,
} as const;

const eventSelect = {
  id: true,
  status: true,
  note: true,
  created_at: true,
  agency: {
    select: {
      id: true,
      name: true,
      location: true,
      latitude: true,
      longitude: true,
    },
  },
} as const;

// Paquete + contacto + recorrido, ordenado cronológicamente.
const trackingSelect = {
  ...packageSelect,
  contact: { select: { id: true, first_name: true, last_name: true } },
  events: { select: eventSelect, orderBy: { created_at: "asc" } },
} as const;

type CheckpointInput = {
  status: PackageStatus;
  agency_id?: string | null;
  note?: string;
};

type Tx = Prisma.TransactionClient;

/**
 * Un paquete con cobro a destino (alguna transacción COLLECT) solo puede
 * entregarse si tiene un pago APROBADO o en EFECTIVO (no rechazado).
 */
async function assertCollectSettled(tx: Tx, packageId: string) {
  const collect = await tx.transactions.findMany({
    where: { package_id: packageId, kind: "COLLECT", deleted_at: null },
    select: { status: true, method: true },
  });
  if (collect.length === 0) return;
  const settled = collect.some(
    (t) => t.status === "APPROVED" || (t.method === "CASH" && t.status !== "REJECTED"),
  );
  if (!settled) {
    throw new Error("COLLECT_PENDING");
  }
}

/** Sincroniza stage_id con la etapa del sistema que respalda `status`. */
async function syncSystemStage(tx: Tx, packageId: string, status: PackageStatus) {
  const stage = await tx.pipeline_stages.findFirst({
    where: { status, is_system: true },
    select: { id: true },
  });
  if (stage) {
    await tx.packages.update({
      where: { id: packageId },
      data: { stage_id: stage.id },
      select: { id: true },
    });
  }
  return stage?.id ?? null;
}

export class PackageRepository {
  async findAll(scope?: AgencyScope): Promise<PackageEntity[]> {
    return await prisma.packages.findMany({
      // Acota por la agencia dueña del contacto (alcance por sede / subcuenta).
      where: {
        deleted_at: null,
        ...(scope && !scope.all
          ? { contact: { agency_id: { in: scope.ids } } }
          : {}),
      },
      select: packageSelect,
      orderBy: { created_at: "desc" },
    });
  }

  async findById(id: string): Promise<PackageEntity | null> {
    return await prisma.packages.findUnique({
      where: { id: id },
      select: packageSelect,
    });
  }

  // Agencia dueña de un contacto. `undefined` si el contacto no existe,
  // `null` si no tiene agencia asignada. Se usa para el alcance de escritura.
  async findContactAgencyId(
    contactId: string,
  ): Promise<string | null | undefined> {
    const contact = await prisma.users_information.findUnique({
      where: { id: contactId },
      select: { agency_id: true },
    });
    return contact?.agency_id;
  }

  // Agencia dueña del contacto de un paquete (paquete → contacto → agencia).
  async findAgencyIdByPackageId(
    id: string,
  ): Promise<string | null | undefined> {
    const pkg = await prisma.packages.findUnique({
      where: { id: id },
      select: { contact: { select: { agency_id: true } } },
    });
    return pkg?.contact?.agency_id;
  }

  /** Rastreo por código: paquete + contacto + recorrido completo. */
  async findByTrackingCode(code: string) {
    return await prisma.packages.findUnique({
      where: { tracking_code: code },
      select: trackingSelect,
    });
  }

  async create(
    body: CreatePackageBody,
    trackingCode: string,
  ): Promise<PackageEntity> {
    return await prisma.$transaction((tx) =>
      this.createWithClient(tx, body, trackingCode),
    );
  }

  /**
   * Crea el paquete dentro de una transacción ya abierta: fija el código de
   * rastreo, vincula la etapa del pipeline del status inicial y escribe el
   * primer checkpoint (agencia de origen del envío). Permite crear paquetes de
   * forma atómica junto con su envío reutilizando esta misma lógica.
   */
  async createWithClient(
    tx: Prisma.TransactionClient,
    body: CreatePackageBody,
    trackingCode: string,
  ): Promise<PackageEntity> {
    const created = await tx.packages.create({
      data: {
        tracking_code: trackingCode,
        description: body.description,
        weight_kg: body.weight_kg,
        dimensions: body.dimensions ?? "",
        contact_id: body.contact_id,
        order_id: body.order_id ?? null,
        ...(body.image_urls ? { image_urls: body.image_urls } : {}),
        ...(body.status ? { status: body.status } : {}),
      },
      select: packageSelect,
    });

    // Vincula la etapa del pipeline que respalda el status inicial.
    const stage = await tx.pipeline_stages.findFirst({
      where: { status: created.status, is_system: true },
      select: { id: true },
    });
    if (stage) {
      await tx.packages.update({
        where: { id: created.id },
        data: { stage_id: stage.id },
      });
      created.stage_id = stage.id;
    }

    // Primer checkpoint: la agencia de origen del envío, si existe.
    let agencyId: string | null = null;
    if (created.order_id) {
      const order = await tx.orders.findUnique({
        where: { id: created.order_id },
        select: { origin_agency_id: true },
      });
      agencyId = order?.origin_agency_id ?? null;
    }
    await tx.package_events.create({
      data: {
        package_id: created.id,
        status: created.status,
        agency_id: agencyId,
        note: "Paquete registrado",
      },
    });

    return created;
  }

  async update(id: string, body: CreatePackageBody) {
    // El tracking_code nunca cambia después de generado.
    return await prisma.$transaction(async (tx) => {
      const before = await tx.packages.findUnique({
        where: { id: id },
        select: { status: true },
      });
      if (before && body.status === "DELIVERED" && before.status !== "DELIVERED") {
        await assertCollectSettled(tx, id);
      }
      const updated = await tx.packages.update({
        where: { id: id },
        data: {
          description: body.description,
          weight_kg: body.weight_kg,
          dimensions: body.dimensions ?? "",
          contact_id: body.contact_id,
          ...(body.order_id !== undefined ? { order_id: body.order_id } : {}),
          ...(body.image_urls ? { image_urls: body.image_urls } : {}),
          ...(body.status ? { status: body.status } : {}),
        },
        select: packageSelect,
      });

      // Registra un movimiento y sincroniza la etapa cuando el estado cambia.
      if (before && body.status && body.status !== before.status) {
        await tx.package_events.create({
          data: {
            package_id: id,
            status: updated.status,
            note: "Estado actualizado",
          },
        });
        const stageId = await syncSystemStage(tx, id, updated.status);
        if (stageId) updated.stage_id = stageId;
      }

      return { package: updated, previousStatus: before?.status ?? null };
    });
  }

  /**
   * Mueve un paquete a una etapa del pipeline (tablero). Si la etapa respalda
   * un status del sistema, sincroniza `status` y registra un checkpoint.
   * Devuelve { package, backingStatus } para que el servicio dispare eventos.
   */
  async setStage(id: string, stageId: string) {
    return await prisma.$transaction(async (tx) => {
      const stage = await tx.pipeline_stages.findUnique({
        where: { id: stageId },
        select: { id: true, name: true, status: true },
      });
      if (!stage) {
        throw new Error("STAGE_NOT_FOUND");
      }
      const before = await tx.packages.findUnique({
        where: { id: id },
        select: { status: true, stage_id: true },
      });
      if (!before) {
        throw new Error("PACKAGE_NOT_FOUND");
      }
      if (stage.status === "DELIVERED" && before.status !== "DELIVERED") {
        await assertCollectSettled(tx, id);
      }
      const updated = await tx.packages.update({
        where: { id: id },
        data: {
          stage_id: stage.id,
          ...(stage.status ? { status: stage.status } : {}),
        },
        select: packageSelect,
      });
      // Checkpoint solo para etapas del sistema (tienen status válido).
      if (stage.status && stage.status !== before.status) {
        await tx.package_events.create({
          data: {
            package_id: id,
            status: stage.status,
            note: `Movido a "${stage.name}"`,
          },
        });
      }
      return {
        package: updated,
        backingStatus: stage.status,
        previousStatus: before.status,
        stageChanged: before.stage_id !== stage.id,
      };
    });
  }

  /** Registra un movimiento manual y actualiza el estado y la etapa del paquete. */
  async addCheckpoint(id: string, data: CheckpointInput) {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.packages.findUnique({
        where: { id: id },
        select: { status: true },
      });
      if (!before) {
        throw new Error("PACKAGE_NOT_FOUND");
      }
      if (data.status === "DELIVERED" && before.status !== "DELIVERED") {
        await assertCollectSettled(tx, id);
      }
      await tx.packages.update({
        where: { id: id },
        data: { status: data.status },
        select: { id: true },
      });
      await syncSystemStage(tx, id, data.status);
      await tx.package_events.create({
        data: {
          package_id: id,
          status: data.status,
          agency_id: data.agency_id ?? null,
          note: data.note ?? "",
        },
      });
      const tracking = await tx.packages.findUnique({
        where: { id: id },
        select: trackingSelect,
      });
      return { tracking, previousStatus: before.status };
    });
  }

  async delete(id: string): Promise<void> {
    await prisma.packages.delete({
      where: { id: id },
    });
  }

  // Elimina un movimiento (checkpoint) del recorrido (solo superadmin). Acota
  // por paquete y recalcula estado y etapa desde el último movimiento restante.
  async deleteEvent(packageId: string, eventId: string) {
    return await prisma.$transaction(async (tx) => {
      const removed = await tx.package_events.deleteMany({
        where: { id: eventId, package_id: packageId },
      });
      if (removed.count === 0) {
        throw new Error("EVENT_NOT_FOUND");
      }
      const latest = await tx.package_events.findFirst({
        where: { package_id: packageId },
        orderBy: { created_at: "desc" },
        select: { status: true },
      });
      if (latest) {
        await tx.packages.update({
          where: { id: packageId },
          data: { status: latest.status },
          select: { id: true },
        });
        await syncSystemStage(tx, packageId, latest.status);
      }
      return await tx.packages.findUnique({
        where: { id: packageId },
        select: trackingSelect,
      });
    });
  }
}
