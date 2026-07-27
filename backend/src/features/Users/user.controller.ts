import type {Request, Response} from 'express';
import { UserService } from './user.service.js';
import type { CreatedUser, UserResponse } from './user.types.js';
import type { ErrorResponse } from '../../shared/error.responses.types.js';
import { recordAudit } from '../Audit/audit.helper.js';
import { getAuthUser } from '../Auth/auth.middleware.js';
import { roles } from '../../generated/prisma/client.js';

export class UserController {
    constructor (private userService: UserService){}

    public getUsers = async (_req: Request, res: Response<UserResponse[]>) => {
        const users = await this.userService.getAllUsers();
        return res.status(200).json(users);
    }

    public getUserById = async(req: Request<{id: string}>, res: Response<UserResponse | ErrorResponse>) => {
        const {id} = req.params;
        const user = await this.userService.getUserById(id);

        if(user){
            return res.status(200).json(user);
        } else {
            return res.status(404).json({"status": "error", "message": "El usuario solicitado no existe."})
        }
    }

    public createUser = async (req: Request, res: Response<CreatedUser | ErrorResponse>) => {
        try {
            const user = await this.userService.createUser(req.body);
            await recordAudit(req, {
                action: "user.create",
                entity: "user",
                entity_id: user?.id ?? null,
                detail: `Creó el usuario ${user?.email ?? ""}`,
            });
            return res.status(201).json(user);
        } catch (error){
            return res.status(400).json({"status": "error", "message": error instanceof Error ? error.message : "No se pudo crear el usuario. Revisa los datos enviados."})
        }
    }

    public updateUser = async (req: Request<{id: string}, {}>, res: Response<UserResponse | ErrorResponse>) => {
        try {
            const {id} = req.params;

            const requester = getAuthUser(req);
            if (!requester) {
                return res.status(401).json({"status": "error", "message": "Necesitas iniciar sesión para acceder a este recurso."});
            }

            const target = await this.userService.getUserById(id);
            if (!target) {
                return res.status(404).json({"status": "error", "message": "El usuario solicitado no existe."});
            }

            // Solo un SUPERADMIN puede modificar la cuenta de otro SUPERADMIN.
            if (target.role === roles.SUPERADMIN && requester.role !== roles.SUPERADMIN) {
                return res.status(403).json({"status": "error", "message": "No tienes permisos para modificar una cuenta de superadministrador."});
            }

            // Solo un SUPERADMIN puede otorgar el rol SUPERADMIN (evita escalada de privilegios).
            if (req.body?.role === roles.SUPERADMIN && requester.role !== roles.SUPERADMIN) {
                return res.status(403).json({"status": "error", "message": "No tienes permisos para asignar el rol de superadministrador."});
            }

            const user = await this.userService.updateUser(id, req.body);
            await recordAudit(req, {
                action: "user.update",
                entity: "user",
                entity_id: id,
                detail: `Actualizó el usuario ${user?.email ?? id}`,
            });
            return res.status(200).json(user);
        } catch (error){
            return res.status(400).json({"status": "error", "message": error instanceof Error ? error.message : "No se pudo actualizar el usuario. Revisa los datos enviados."})
        }
    }
    
    public deleteUser = async (req: Request<{id: string}, {}>, res: Response<ErrorResponse>) => {
        try {
            const {id} = req.params;

            const requester = getAuthUser(req);
            if (!requester) {
                return res.status(401).json({"status": "error", "message": "Necesitas iniciar sesión para acceder a este recurso."});
            }

            const target = await this.userService.getUserById(id);
            if (!target) {
                return res.status(404).json({"status": "error", "message": "El usuario solicitado no existe."});
            }

            // Solo un SUPERADMIN puede eliminar la cuenta de otro SUPERADMIN.
            if (target.role === roles.SUPERADMIN && requester.role !== roles.SUPERADMIN) {
                return res.status(403).json({"status": "error", "message": "No tienes permisos para eliminar una cuenta de superadministrador."});
            }

            await this.userService.deleteUser(id);
            await recordAudit(req, {
                action: "user.delete",
                entity: "user",
                entity_id: id,
                detail: `Eliminó el usuario ${id}`,
            });
            return res.status(204).json();
        } catch (error){
            const message = error instanceof Error ? error.message : "No se pudo eliminar: el usuario no existe o ya fue eliminado.";
            const status = message.includes("envíos o agencias") ? 409 : 404;
            return res.status(status).json({"status": "error", "message": message})
        }
    }
}