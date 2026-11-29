import type { Request, Response } from "express";
import {
  AutomationService,
  AutomationServiceError,
} from "./automation.service.js";
import type { AutomationResponse } from "./automation.types.js";
import type { ErrorResponse } from "../../shared/error.responses.types.js";
import type { CreateAutomationBody, TestSendBody } from "./automation.schema.js";
import type { RunAutomationBody, TestStepBody } from "./run.schema.js";
import {
  runRepo,
  subscribeAutomationUpdates,
  type AutomationUpdate,
} from "./engine/index.js";
import {
  getMessageProvider,
  NoProviderError,
  type Channel,
} from "./engine/providers.js";
import { testStep, StepTestError } from "./engine/testStep.js";
import { recordAudit } from "../Audit/audit.helper.js";
import { sendEmail } from "../../shared/mailer.js";
import { resolveAgencyScope, resolveWriteScope, scopeAllowsAgency } from "../Auth/agencyScope.js";

export class AutomationController {
    constructor(private automationService: AutomationService) {}

    public getAutomations = async (req: Request, res: Response<AutomationResponse[]>) => {
        const scope = await resolveAgencyScope(req);
        const automations = await this.automationService.getAllAutomations(scope);
        return res.status(200).json(automations);
    }

    public getAutomationById = async (req: Request<{id: string}>, res: Response<AutomationResponse | ErrorResponse>) => {
        const {id} = req.params;
        const automation = await this.automationService.getAutomationById(id);

        if (automation) {
            return res.status(200).json(automation);
        } else {
            return res.status(404).json({"status": "error", "message": "La automatización solicitada no existe."})
        }
    }

    public createAutomation = async (req: Request<{}, {}, CreateAutomationBody>, res: Response<AutomationResponse | ErrorResponse>) => {
        try {
            // Asigna la subcuenta activa (si hay una) como dueña del flujo.
            const scope = await resolveAgencyScope(req);
            const agencyId = !scope.all && scope.ids.length === 1 ? scope.ids[0] : null;
            // Un usuario de subcuenta debe crear el flujo dentro de una de SUS
            // agencias; sin subcuenta seleccionada no puede crear un flujo global.
            const writeScope = await resolveWriteScope(req);
            if (!writeScope.all && !scopeAllowsAgency(writeScope, agencyId)) {
                return res.status(403).json({"status": "error", "message": "Selecciona una subcuenta para crear la automatización."})
            }
            const automation = await this.automationService.createAutomation(req.body, agencyId);
            return res.status(201).json(automation);
        } catch (error) {
            return res.status(400).json({"status": "error", "message": error instanceof Error ? error.message : "No se pudo guardar la automatización. Revisa los datos enviados."})
        }
    }

    // Envío de prueba desde el editor de flujos o el constructor de correos.
    // El correo se envía de verdad (Resend); el resto de canales se simula
    // honestamente si no hay proveedor real conectado.
    public testSend = async (req: Request<{}, {}, TestSendBody>, res: Response) => {
        const { channel, to, subject, message, html } = req.body;
        try {
            if (channel === "send_email" && html && html.trim()) {
                const result = await sendEmail({
                    to,
                    subject: subject?.trim() || "Prueba de Dr Logistics",
                    html,
                });
                if (!result.sent) {
                    return res.status(502).json({ status: "error", message: result.error ?? "El proveedor de correo rechazó el envío." });
                }
                return res.status(200).json({
                    detail: result.simulated
                        ? `Correo de prueba simulado a ${to} (define RESEND_API_KEY para enviarlo de verdad).`
                        : `Correo de prueba enviado a ${to}.`,
                    simulated: result.simulated,
                });
            }
            const { detail } = await getMessageProvider().send({
                channel: channel as Channel,
                to,
                message: message ?? "",
                ...(channel === "send_email" ? { subject: subject ?? "" } : {}),
            });
            return res.status(200).json({ detail, simulated: false });
        } catch (error) {
            if (error instanceof NoProviderError) {
                // Sin integración real: se reporta como simulación para no bloquear la prueba.
                return res.status(200).json({
                    detail: `Envío de prueba simulado a ${to} (canal sin proveedor real conectado).`,
                    simulated: true,
                });
            }
            return res.status(400).json({
                status: "error",
                message: error instanceof Error ? error.message : "No se pudo enviar la prueba.",
            });
        }
    }

    public updateAutomation = async (req: Request<{id: string}, {}, CreateAutomationBody>, res: Response<AutomationResponse | ErrorResponse>) => {
        try {
            const {id} = req.params;
            const existing = await this.automationService.getAutomationById(id);
            if (!existing) {
                return res.status(404).json({"status": "error", "message": "La automatización solicitada no existe."})
            }
            // Solo se puede editar un flujo de una de las agencias del usuario
            // (los flujos sin agencia solo los editan ADMIN/SUPERADMIN).
            const scope = await resolveWriteScope(req);
            if (!scopeAllowsAgency(scope, existing.agency_id)) {
                return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
            }
            const automation = await this.automationService.updateAutomation(id, req.body);
            return res.status(200).json(automation);
        } catch (error) {
            if (error instanceof AutomationServiceError) {
                return res.status(error.statusCode).json({"status": "error", "message": error.message})
            }
            return res.status(400).json({"status": "error", "message": "No se pudo actualizar la automatización."})
        }
    }

    public triggerAutomation = async (req: Request<{id: string}>, res: Response) => {
        try {
            const {id} = req.params;
            const result = await this.automationService.triggerAutomation(id, req.body);
            return res.status(202).json(result);
        } catch (error) {
            if (error instanceof AutomationServiceError) {
                return res.status(error.statusCode).json({"status": "error", "message": error.message})
            }
            return res.status(500).json({"status": "error", "message": "No se pudo disparar la automatización."})
        }
    }

    // Ejecución manual ("Ejecutar"): inscribe un contacto (o una muestra) y lo
    // hace recorrer el flujo en vivo.
    public runAutomation = async (req: Request<{id: string}, {}, RunAutomationBody>, res: Response) => {
        try {
            const {id} = req.params;
            const existing = await this.automationService.getAutomationById(id);
            if (!existing) {
                return res.status(404).json({"status": "error", "message": "La automatización solicitada no existe."})
            }
            const scope = await resolveWriteScope(req);
            if (!scopeAllowsAgency(scope, existing.agency_id)) {
                return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
            }
            let contactId = req.body?.contact_id ?? null;
            if (!contactId) {
                contactId = await runRepo.findSampleContactId();
            }
            const result = await this.automationService.runAutomation(id, contactId);
            return res.status(202).json(result);
        } catch (error) {
            if (error instanceof AutomationServiceError) {
                return res.status(error.statusCode).json({"status": "error", "message": error.message})
            }
            return res.status(500).json({"status": "error", "message": "No se pudo ejecutar la automatización."})
        }
    }

    // "Probar este paso": ejecuta un solo nodo contra un contacto, sin inscribirlo
    // ni crear una ejecución. Los efectos del paso ocurren de verdad.
    public testStep = async (req: Request<{id: string, nodeId: string}, {}, TestStepBody>, res: Response) => {
        try {
            const {id, nodeId} = req.params;
            const existing = await this.automationService.getAutomationById(id);
            if (!existing) {
                return res.status(404).json({"status": "error", "message": "La automatización solicitada no existe."})
            }
            const scope = await resolveWriteScope(req);
            if (!scopeAllowsAgency(scope, existing.agency_id)) {
                return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
            }
            const contact = await runRepo.loadContact(req.body.contact_id);
            if (!contact) {
                return res.status(404).json({"status": "error", "message": "El contacto de prueba no existe."})
            }
            if (!scopeAllowsAgency(scope, contact.agency_id)) {
                return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
            }
            const outcome = await testStep(existing.definition, nodeId, contact.id, runRepo);
            await recordAudit(req, {
                action: "automation.test_step",
                entity: "automation",
                entity_id: id,
                detail: `Probó el paso ${nodeId} del flujo "${existing.name}" con el contacto ${contact.id}: ${outcome.result}`,
                agency_id: existing.agency_id,
            });
            return res.status(200).json(outcome);
        } catch (error) {
            if (error instanceof StepTestError) {
                return res.status(error.statusCode).json({"status": "error", "message": error.message})
            }
            return res.status(500).json({"status": "error", "message": "No se pudo probar el paso."})
        }
    }

    // Ejecuciones (inscripciones) de un flujo con su registro, para las vistas
    // de historial y registros del editor.
    public listRuns = async (req: Request<{id: string}>, res: Response) => {
        const {id} = req.params;
        const runs = await runRepo.listRunsByAutomation(id);
        const payload = runs.map((run) => {
            const context = (run.context as { contactName?: string } | null) ?? null;
            const contactName = run.contact
                ? `${run.contact.first_name} ${run.contact.last_name}`.trim()
                : context?.contactName ?? "Contacto externo";
            return {
                id: run.id,
                automation_id: run.automation_id,
                contact_id: run.contact_id,
                contact_name: contactName,
                status: run.status,
                current_node_id: run.current_node_id,
                trigger: run.trigger,
                started_at: run.started_at.toISOString(),
                updated_at: run.updated_at.toISOString(),
                events: run.events.map((event) => ({
                    id: event.id,
                    run_id: event.run_id,
                    node_id: event.node_id,
                    kind: event.kind,
                    result: event.result,
                    detail: event.detail,
                    created_at: event.created_at.toISOString(),
                })),
            };
        });
        return res.status(200).json(payload);
    }

    // Reintenta una ejecución: full (reinscribe) o failed (repite fallidos).
    public retryRun = async (req: Request<{id: string, runId: string}, {}, {mode?: string}>, res: Response) => {
        try {
            const {runId} = req.params;
            // La ejecución pertenece a un flujo: valida el alcance sobre su agencia.
            const run = await runRepo.getRun(runId);
            const automation = run ? await this.automationService.getAutomationById(run.automation_id) : null;
            const scope = await resolveWriteScope(req);
            if (!scopeAllowsAgency(scope, automation?.agency_id)) {
                return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
            }
            const mode = req.body?.mode === "full" ? "full" : "failed";
            const result = await this.automationService.retryRun(runId, mode);
            return res.status(202).json(result);
        } catch (error) {
            if (error instanceof AutomationServiceError) {
                return res.status(error.statusCode).json({"status": "error", "message": error.message})
            }
            return res.status(500).json({"status": "error", "message": "No se pudo reintentar la ejecución."})
        }
    }

    // Inscripciones de un contacto en cualquier flujo, para su ficha.
    public listRunsByContact = async (req: Request<{contactId: string}>, res: Response) => {
        const {contactId} = req.params;
        const runs = await runRepo.listRunsByContact(contactId);
        const payload = runs.map((run) => ({
            id: run.id,
            automation_id: run.automation_id,
            automation_name: run.automation?.name ?? "Flujo",
            status: run.status,
            current_node_id: run.current_node_id,
            trigger: run.trigger,
            started_at: run.started_at.toISOString(),
            updated_at: run.updated_at.toISOString(),
            events: run.events.map((event) => ({
                id: event.id,
                run_id: event.run_id,
                node_id: event.node_id,
                kind: event.kind,
                result: event.result,
                detail: event.detail,
                created_at: event.created_at.toISOString(),
            })),
        }));
        return res.status(200).json(payload);
    }

    // Stream SSE: reenvía cada cambio de estado de las ejecuciones de este
    // flujo. Autenticado por ?token= (ver requireAdminQueryToken).
    public streamAutomation = (req: Request<{id: string}>, res: Response) => {
        const {id} = req.params;
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        // Evita el buffering de proxies intermedios.
        res.setHeader("X-Accel-Buffering", "no");
        res.flushHeaders?.();
        res.write("retry: 3000\n\n");

        const unsubscribe = subscribeAutomationUpdates((update: AutomationUpdate) => {
            if (update.automationId !== id) {
                return;
            }
            res.write(`data: ${JSON.stringify(update)}\n\n`);
        });

        // Ping periódico para mantener viva la conexión.
        const keepAlive = setInterval(() => res.write(": ping\n\n"), 25_000);

        req.on("close", () => {
            clearInterval(keepAlive);
            unsubscribe();
            res.end();
        });
    }

    public deleteAutomation = async (req: Request<{id: string}, {}>, res: Response<ErrorResponse>) => {
        try {
            const {id} = req.params;
            const existing = await this.automationService.getAutomationById(id);
            if (!existing) {
                return res.status(404).json({"status": "error", "message": "No se pudo eliminar: la automatización no existe o ya fue eliminada."})
            }
            const scope = await resolveWriteScope(req);
            if (!scopeAllowsAgency(scope, existing.agency_id)) {
                return res.status(403).json({"status": "error", "message": "No tienes permiso para gestionar datos de esa agencia."})
            }
            await this.automationService.deleteAutomation(id);
            return res.status(204).json();
        } catch (error) {
            if (error instanceof AutomationServiceError) {
                return res.status(error.statusCode).json({"status": "error", "message": error.message})
            }
            return res.status(404).json({"status": "error", "message": "No se pudo eliminar la automatización."})
        }
    }
}
