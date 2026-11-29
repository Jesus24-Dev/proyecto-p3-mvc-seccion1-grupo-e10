import type { Request, Response } from "express";
import { PackageService, PackageServiceError } from "./package.service.js";
import type { PackageResponse, TrackingResponse } from "./package.types.js";
import type { ErrorResponse } from "../../shared/error.responses.types.js";
import type { AddCheckpointBody, CreatePackageBody, MoveStageBody } from "./package.schema.js";
import { recordAudit } from "../Audit/audit.helper.js";
import { notify } from "../Notifications/notification.helper.js";
import { firePackageDelivered, fireStageChanged, safeFire } from "../Automations/engine/index.js";
import { resolveAgencyScope, resolveWriteScope, scopeAllowsAgency } from "../Auth/agencyScope.js";

export class PackageController {
    constructor(private packageService: PackageService) {}

    public getPackages = async (req: Request, res: Response<PackageResponse[]>) => {
        const scope = await resolveAgencyScope(req);
        const packages = await this.packageService.getAllPackages(scope);
        return res.status(200).json(packages);
    }

    public getPackageById = async (req: Request<{id: string}>, res: Response<PackageResponse | ErrorResponse>) => {
        const {id} = req.params;
        const scope = await resolveAgencyScope(req);
        const agencyId = await this.packageService.getPackageAgencyId(id);
        const foundPackage = scopeAllowsAgency(scope, agencyId)
            ? await this.packageService.getPackageById(id)
            : null;

        if (foundPackage) {
            return res.status(200).json(foundPackage);
        } else {
            return res.status(404).json({"status": "error", "message": "El paquete solicitado no existe."})
        }
    }

    public getPackageByTrackingCode = async (req: Request<{code: string}>, res: Response<TrackingResponse | ErrorResponse>) => {
        try {
            const {code} = req.params;
            const tracking = await this.packageService.getPackageByTrackingCode(code);
            return res.status(200).json(tracking);
        } catch (error) {
            if (error instanceof PackageServiceError) {
                return res.status(error.statusCode).json({"status": "error", "message": error.message})
            }
            return res.status(500).json({"status": "error", "message": "No se pudo obtener el rastreo del paquete."})
        }
    }

    public addCheckpoint = async (req: Request<{id: string}, {}, AddCheckpointBody>, res: Response<TrackingResponse | ErrorResponse>) => {
        try {
            const {id} = req.params;
            // El paquete debe pertenecer a una de las agencias del usuario.
            const scope = await resolveWriteScope(req);
            const agencyId = await this.packageService.getPackageAgencyId(id);
            if (!scopeAllowsAgency(scope, agencyId)) {
                return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
            }
            const {tracking, previousStatus} = await this.packageService.addCheckpoint(id, req.body);
            await recordAudit(req, {
                action: "package.status_change",
                entity: "package",
                entity_id: id,
                detail: `Cambió el estado del paquete ${tracking.tracking_code} a ${req.body.status}`,
                agency_id: agencyId ?? null,
            });
            const delivered = req.body.status === "DELIVERED" && previousStatus !== "DELIVERED";
            await notify({
                kind: delivered ? "DELIVERY" : "STATE",
                title: delivered ? "Entrega realizada" : "Cambio de estado",
                body: `Paquete ${tracking.tracking_code}: ${req.body.status}`,
                entity_id: id,
            });
            // Dispara las automatizaciones que escuchan "paquete entregado".
            if (delivered) {
                safeFire(firePackageDelivered(id), "package_delivered");
            }
            return res.status(201).json(tracking);
        } catch (error) {
            if (error instanceof PackageServiceError) {
                return res.status(error.statusCode).json({"status": "error", "message": error.message})
            }
            return res.status(400).json({"status": "error", "message": "No se pudo registrar el movimiento. Revisa los datos enviados."})
        }
    }

    public deleteCheckpoint = async (req: Request<{id: string, eventId: string}>, res: Response<TrackingResponse | ErrorResponse>) => {
        try {
            const {id, eventId} = req.params;
            const tracking = await this.packageService.deleteCheckpoint(id, eventId);
            await recordAudit(req, {
                action: "package.event_delete",
                entity: "package",
                entity_id: id,
                detail: `Eliminó un movimiento del paquete ${tracking.tracking_code}`,
            });
            return res.status(200).json(tracking);
        } catch (error) {
            if (error instanceof PackageServiceError) {
                return res.status(error.statusCode).json({"status": "error", "message": error.message})
            }
            return res.status(400).json({"status": "error", "message": "No se pudo eliminar el movimiento."})
        }
    }

    public createPackage = async (req: Request<{}, {}, CreatePackageBody>, res: Response<PackageResponse | ErrorResponse>) => {
        try {
            // El contacto del paquete debe pertenecer a una de las agencias del usuario.
            const scope = await resolveWriteScope(req);
            const agencyId = await this.packageService.getContactAgencyId(req.body.contact_id);
            if (!scopeAllowsAgency(scope, agencyId)) {
                return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
            }
            const createdPackage = await this.packageService.createPackage(req.body);
            await recordAudit(req, {
                action: "package.create",
                entity: "package",
                entity_id: createdPackage.id,
                detail: `Registró el paquete ${createdPackage.tracking_code}`,
                agency_id: agencyId ?? null,
            });
            await notify({
                kind: "PACKAGE",
                title: "Paquete recibido",
                body: `Nuevo paquete ${createdPackage.tracking_code} registrado.`,
                entity_id: createdPackage.id,
            });
            return res.status(201).json(createdPackage);
        } catch (error) {
            if (error instanceof PackageServiceError) {
                return res.status(error.statusCode).json({"status": "error", "message": error.message})
            }
            return res.status(400).json({"status": "error", "message": error instanceof Error ? error.message : "No se pudo registrar el paquete. Revisa los datos enviados."})
        }
    }

    public updatePackage = async (req: Request<{id: string}, {}, CreatePackageBody>, res: Response<PackageResponse | ErrorResponse>) => {
        try {
            const {id} = req.params;
            // El paquete actual (y el contacto nuevo, si se reasigna) debe estar en el alcance.
            const scope = await resolveWriteScope(req);
            if (!scopeAllowsAgency(scope, await this.packageService.getPackageAgencyId(id))) {
                return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
            }
            if (req.body.contact_id && !scopeAllowsAgency(scope, await this.packageService.getContactAgencyId(req.body.contact_id))) {
                return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
            }
            const {package: updatedPackage, previousStatus} = await this.packageService.updatePackage(id, req.body);
            // Solo dispara el flujo si el estado cambia realmente a "entregado".
            if (req.body.status === "DELIVERED" && previousStatus !== "DELIVERED") {
                safeFire(firePackageDelivered(id), "package_delivered");
            }
            return res.status(200).json(updatedPackage);
        } catch (error) {
            if (error instanceof PackageServiceError) {
                return res.status(error.statusCode).json({"status": "error", "message": error.message})
            }
            return res.status(400).json({"status": "error", "message": "No se pudo actualizar el paquete. Revisa los datos enviados."})
        }
    }

    public moveStage = async (req: Request<{id: string}, {}, MoveStageBody>, res: Response<PackageResponse | ErrorResponse>) => {
        try {
            const {id} = req.params;
            const {stage_id} = req.body;
            // El paquete debe pertenecer a una de las agencias del usuario.
            const scope = await resolveWriteScope(req);
            const agencyId = await this.packageService.getPackageAgencyId(id);
            if (!scopeAllowsAgency(scope, agencyId)) {
                return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
            }
            const {package: moved, backingStatus, previousStatus, stageChanged} = await this.packageService.moveToStage(id, stage_id);
            await recordAudit(req, {
                action: "package.stage_change",
                entity: "package",
                entity_id: id,
                detail: `Movió el paquete ${moved.tracking_code} en el tablero`,
                agency_id: agencyId ?? null,
            });
            // Dispara automatizaciones por cambio de etapa (y de entrega).
            if (stageChanged) {
                safeFire(fireStageChanged(id, stage_id), "package_stage_changed");
            }
            if (backingStatus === "DELIVERED" && previousStatus !== "DELIVERED") {
                safeFire(firePackageDelivered(id), "package_delivered");
            }
            return res.status(200).json(moved);
        } catch (error) {
            if (error instanceof PackageServiceError) {
                return res.status(error.statusCode).json({"status": "error", "message": error.message})
            }
            return res.status(400).json({"status": "error", "message": "No se pudo mover el paquete."})
        }
    }

    public deletePackage = async (req: Request<{id: string}, {}>, res: Response<ErrorResponse>) => {
        try {
            const {id} = req.params;
            const scope = await resolveWriteScope(req);
            if (!scopeAllowsAgency(scope, await this.packageService.getPackageAgencyId(id))) {
                return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
            }
            await this.packageService.deletePackage(id);
            return res.status(204).json();
        } catch (error) {
            if (error instanceof PackageServiceError) {
                return res.status(error.statusCode).json({"status": "error", "message": error.message})
            }
            return res.status(404).json({"status": "error", "message": "No se pudo eliminar: el paquete no existe o ya fue eliminado."})
        }
    }
}
