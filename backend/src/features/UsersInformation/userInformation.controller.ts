import type {Request, Response} from 'express';
import { UserInformationService } from './userInformation.service.js';
import type { UserInformationResponse } from './userInformation.types.js';
import type { ErrorResponse } from '../../shared/error.responses.types.js';
import type { CreateUserInformationBody } from './userInformation.schema.js';
import { recordAudit } from '../Audit/audit.helper.js';
import { resolveAgencyScope, resolveWriteScope, scopeAllowsAgency } from '../Auth/agencyScope.js';
import { fireContactCreated, fireTagAdded, safeFire } from '../Automations/engine/index.js';

export class UserInformationController {
    constructor (private userInformationService: UserInformationService){}

    public getUsersInformation = async (req: Request, res: Response<UserInformationResponse[]>) => {
        const scope = await resolveAgencyScope(req);
        const usersInformation = await this.userInformationService.getAllUsersInformation(scope);
        return res.status(200).json(usersInformation);
    }

    public getUserInformationById = async(req: Request<{id: string}>, res: Response<UserInformationResponse | ErrorResponse>) => {
        const {id} = req.params;
        const userInformation = await this.userInformationService.getUserInformationById(id);

        if(userInformation){
            return res.status(200).json(userInformation);
        } else {
            return res.status(404).json({"status": "error", "message": "La información solicitada no existe."})
        }
    }

    public getUserInformationByUserId = async(req: Request<{user_id: string}>, res: Response<UserInformationResponse | ErrorResponse>) => {
        const {user_id} = req.params;
        const userInformation = await this.userInformationService.getUserInformationByUserId(user_id);

        if(userInformation){
            return res.status(200).json(userInformation);
        } else {
            return res.status(404).json({"status": "error", "message": "El usuario indicado no tiene información de contacto registrada."})
        }
    }

    public createUserInformation = async (req: Request<{}, {}, CreateUserInformationBody>, res: Response<UserInformationResponse | ErrorResponse>) => {
        // Un usuario acotado debe indicar una de SUS agencias como dueña del contacto.
        const scope = await resolveWriteScope(req);
        if (!scopeAllowsAgency(scope, req.body.agency_id)) {
            return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
        }
        try {
            const userInformation = await this.userInformationService.createUserInformation(req.body);
            await recordAudit(req, {
                action: "client.create",
                entity: "client",
                entity_id: userInformation?.id ?? null,
                detail: `Creó el cliente ${userInformation?.first_name ?? ""} ${userInformation?.last_name ?? ""}`.trim(),
                agency_id: req.body.agency_id ?? null,
            });
            // Dispara las automatizaciones que escuchan "contacto creado".
            if (userInformation?.id) {
                safeFire(fireContactCreated(userInformation.id), "contact_created");
            }
            return res.status(201).json(userInformation);
        } catch (error){
            return res.status(400).json({"status": "error", "message": error instanceof Error ? error.message : "No se pudo guardar la información de contacto. Revisa los datos enviados."})
        }
    }

    public updateUserInformation = async (req: Request<{id: string}, {}, Omit<CreateUserInformationBody, "id" | "user_id">>, res: Response<UserInformationResponse | ErrorResponse>) => {
        try {
            const {id} = req.params;
            const user = await this.userInformationService.updateUserInformation(id, req.body);
            return res.status(200).json(user);
        } catch (error){
            return res.status(400).json({"status": "error", "message": "No se pudo actualizar la información de contacto. Revisa los datos enviados."})
        }
    }

    public updateUserInformationUsingUserId = async (req: Request<{user_id: string}, {}, Omit<CreateUserInformationBody, "id" | "user_id">>, res: Response<UserInformationResponse | ErrorResponse>) => {
        try {
            const {user_id} = req.params;
            const existing = await this.userInformationService.getUserInformationByUserId(user_id);
            if (!existing) {
                return res.status(404).json({"status": "error", "message": "El usuario indicado no tiene información de contacto registrada."})
            }
            // La agencia dueña del contacto (y la nueva, si se reasigna) debe estar en el alcance.
            const scope = await resolveWriteScope(req);
            if (!scopeAllowsAgency(scope, existing.agency_id)) {
                return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
            }
            if (req.body.agency_id && !scopeAllowsAgency(scope, req.body.agency_id)) {
                return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
            }
            const user = await this.userInformationService.updateUserInformationUsingUserId(user_id, req.body);
            return res.status(200).json(user);
        } catch (error){
            return res.status(400).json({"status": "error", "message": "No se pudo actualizar la información de contacto. Revisa los datos enviados."})
        }
    }
    
    // Agrega una etiqueta a un contacto (por su id) y dispara "tag_added".
    public addContactTag = async (req: Request<{id: string}, {}, {tag?: string}>, res: Response<{tags: string[]} | ErrorResponse>) => {
        try {
            const {id} = req.params;
            const tag = (req.body?.tag ?? "").trim();
            if (!tag) {
                return res.status(400).json({"status": "error", "message": "Indica una etiqueta."});
            }
            const tags = await this.userInformationService.addContactTag(id, tag);
            await recordAudit(req, {
                action: "client.tag_add",
                entity: "client",
                entity_id: id,
                detail: `Agregó la etiqueta #${tag}`,
            });
            // Dispara las automatizaciones que escuchan "etiqueta agregada".
            safeFire(fireTagAdded(id, tag), "tag_added");
            return res.status(200).json({tags});
        } catch (error) {
            return res.status(400).json({"status": "error", "message": error instanceof Error ? error.message : "No se pudo agregar la etiqueta."});
        }
    }

    // Quita una etiqueta de un contacto (por su id).
    public removeContactTag = async (req: Request<{id: string, tag: string}>, res: Response<{tags: string[]} | ErrorResponse>) => {
        try {
            const {id, tag} = req.params;
            const tags = await this.userInformationService.removeContactTag(id, decodeURIComponent(tag));
            return res.status(200).json({tags});
        } catch (error) {
            return res.status(400).json({"status": "error", "message": error instanceof Error ? error.message : "No se pudo quitar la etiqueta."});
        }
    }

    public deleteUserInformation = async (req: Request<{id: string}, {}>, res: Response<ErrorResponse>) => {
        try {
            const {id} = req.params;
            await this.userInformationService.deleteUserInformation(id);
            await recordAudit(req, {
                action: "client.delete",
                entity: "client",
                entity_id: id,
                detail: `Eliminó el cliente ${id}`,
            });
            return res.status(204).json();
        } catch (error){
            return res.status(404).json({"status": "error", "message": "No se pudo eliminar: el registro no existe o ya fue eliminado."})
        }
    }

    public getTrashedContacts = async (_req: Request, res: Response) => {
        const trashed = await this.userInformationService.getTrashedContacts();
        return res.status(200).json(trashed);
    }

    public trashContact = async (req: Request<{user_id: string}, {}>, res: Response<ErrorResponse>) => {
        try {
            const {user_id} = req.params;
            await this.userInformationService.trashContactUsingUserId(user_id);
            await recordAudit(req, {
                action: "client.trash",
                entity: "client",
                entity_id: user_id,
                detail: `Envió a la papelera el contacto del usuario ${user_id} (con sus paquetes y pagos)`,
            });
            return res.status(204).json();
        } catch (error){
            const message = error instanceof Error ? error.message : "No se pudo enviar a la papelera.";
            return res.status(404).json({"status": "error", "message": message});
        }
    }

    public restoreContact = async (req: Request<{user_id: string}, {}>, res: Response<ErrorResponse>) => {
        try {
            const {user_id} = req.params;
            await this.userInformationService.restoreContactUsingUserId(user_id);
            await recordAudit(req, {
                action: "client.restore",
                entity: "client",
                entity_id: user_id,
                detail: `Restauró de la papelera el contacto del usuario ${user_id}`,
            });
            return res.status(204).json();
        } catch (error){
            const message = error instanceof Error ? error.message : "No se pudo restaurar el contacto.";
            return res.status(404).json({"status": "error", "message": message});
        }
    }

    public deleteUserInformationUsingUserId = async (req: Request<{user_id: string}, {}>, res: Response<ErrorResponse>) => {
        try {
            const {user_id} = req.params;
            await this.userInformationService.deleteUserInformationUsingUserId(user_id);
            await recordAudit(req, {
                action: "client.delete",
                entity: "client",
                entity_id: user_id,
                detail: `Eliminó el contacto del usuario ${user_id}`,
            });
            return res.status(204).json();
        } catch (error){
            const message = error instanceof Error ? error.message : "No se pudo eliminar: el registro no existe o ya fue eliminado.";
            // FK/registros asociados → 409; el resto → 404.
            const status = message.includes("registros asociados") ? 409 : 404;
            return res.status(status).json({"status": "error", "message": message})
        }
    }
}