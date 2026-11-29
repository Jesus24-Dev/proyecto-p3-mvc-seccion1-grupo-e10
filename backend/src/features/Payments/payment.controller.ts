import type { Request, Response } from "express";
import { PaymentService, PaymentServiceError } from "./payment.service.js";
import type { PaymentResponse } from "./payment.types.js";
import type { ErrorResponse } from "../../shared/error.responses.types.js";
import type { CreatePaymentBody } from "./payment.schema.js";
import { recordAudit } from "../Audit/audit.helper.js";
import { notify } from "../Notifications/notification.helper.js";
import { resolveAgencyScope, resolveWriteScope, scopeAllowsAgency } from "../Auth/agencyScope.js";

export class PaymentController {
  constructor(private paymentService: PaymentService) {}

  public getPayments = async (
    req: Request,
    res: Response<PaymentResponse[]>,
  ) => {
    const scope = await resolveAgencyScope(req);
    const payments = await this.paymentService.getAllPayments(scope);
    return res.status(200).json(payments as PaymentResponse[]);
  };

  public getOrderBalance = async (
    req: Request,
    res: Response,
  ) => {
    try {
      const orderId = req.query["order_id"];
      if (typeof orderId !== "string" || !orderId) {
        return res.status(400).json({ status: "error", message: "Indica el envío (order_id)." });
      }
      return res.status(200).json(await this.paymentService.getOrderBalance(orderId));
    } catch (error) {
      return this.fail(res, error, "No se pudo calcular el saldo.");
    }
  };

  public createPayment = async (
    req: Request<{}, {}, CreatePaymentBody>,
    res: Response<PaymentResponse | ErrorResponse>,
  ) => {
    try {
      // El contacto del pago debe pertenecer a una de las agencias del usuario.
      const scope = await resolveWriteScope(req);
      const agencyId = await this.paymentService.getContactAgencyId(req.body.contact_id);
      if (!scopeAllowsAgency(scope, agencyId)) {
        return res.status(403).json({ status: "error", message: "No tienes permiso para gestionar datos de esa agencia." });
      }
      const payment = await this.paymentService.createPayment(req.body);
      await recordAudit(req, {
        action: "payment.create",
        entity: "payment",
        entity_id: payment.id,
        detail: `Registró el pago ${payment.reference} por ${payment.amount}`,
        agency_id: agencyId ?? null,
      });
      return res.status(201).json(payment as PaymentResponse);
    } catch (error) {
      return this.fail(res, error, "No se pudo registrar el pago.");
    }
  };

  public validatePayment = async (
    req: Request<{ id: string }>,
    res: Response<PaymentResponse | ErrorResponse>,
  ) => {
    try {
      const scope = await resolveWriteScope(req);
      const agencyId = await this.paymentService.getPaymentAgencyId(req.params.id);
      if (!scopeAllowsAgency(scope, agencyId)) {
        return res.status(403).json({ status: "error", message: "No tienes permiso para gestionar datos de esa agencia." });
      }
      const payment = await this.paymentService.validatePayment(req.params.id);
      await recordAudit(req, {
        action: "payment.validate",
        entity: "payment",
        entity_id: payment.id,
        detail: `Validó el pago ${payment.reference}: ${payment.status}`,
        agency_id: agencyId ?? null,
      });
      if (payment.status === "APPROVED") {
        await notify({
          kind: "PAYMENT",
          title: "Pago validado",
          body: `Referencia ${payment.reference} por ${payment.amount} aprobada.`,
          entity_id: payment.id,
        });
      }
      return res.status(200).json(payment as PaymentResponse);
    } catch (error) {
      return this.fail(res, error, "No se pudo validar el pago.");
    }
  };

  public rejectPayment = async (
    req: Request<{ id: string }>,
    res: Response<PaymentResponse | ErrorResponse>,
  ) => {
    try {
      const scope = await resolveWriteScope(req);
      const agencyId = await this.paymentService.getPaymentAgencyId(req.params.id);
      if (!scopeAllowsAgency(scope, agencyId)) {
        return res.status(403).json({ status: "error", message: "No tienes permiso para gestionar datos de esa agencia." });
      }
      const payment = await this.paymentService.rejectPayment(req.params.id);
      await recordAudit(req, {
        action: "payment.reject",
        entity: "payment",
        entity_id: payment.id,
        detail: `Rechazó el pago ${payment.reference}`,
        agency_id: agencyId ?? null,
      });
      return res.status(200).json(payment as PaymentResponse);
    } catch (error) {
      return this.fail(res, error, "No se pudo rechazar el pago.");
    }
  };

  public deletePayment = async (
    req: Request<{ id: string }>,
    res: Response<ErrorResponse>,
  ) => {
    try {
      const scope = await resolveWriteScope(req);
      if (!scopeAllowsAgency(scope, await this.paymentService.getPaymentAgencyId(req.params.id))) {
        return res.status(403).json({ status: "error", message: "No tienes permiso para gestionar datos de esa agencia." });
      }
      await this.paymentService.deletePayment(req.params.id);
      return res.status(204).json();
    } catch (error) {
      return this.fail(res, error, "No se pudo eliminar el pago.");
    }
  };

  private fail(res: Response, error: unknown, fallback: string) {
    if (error instanceof PaymentServiceError) {
      return res
        .status(error.statusCode)
        .json({ status: "error", message: error.message });
    }
    return res.status(400).json({ status: "error", message: fallback });
  }
}
