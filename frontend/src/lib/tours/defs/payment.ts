import type { TourDef } from "../types";

export const paymentTour: TourDef = {
  id: "payment",
  title: "Registrar un pago",
  summary: "Cobros en origen o a destino, y su validación.",
  minutes: 3,
  next: "automation",
  requires: "nav-payments",
  steps: [
    {
      route: "/admin/payments",
      target: "payments-new",
      opens: "payments-form",
      side: "bottom",
      align: "end",
      nextLabel: "Abrir formulario",
      title: "Registrar pago",
      description:
        "Un Pago queda pendiente hasta que se valida. Pulsa el botón para abrir el formulario (o «Abrir formulario»).",
    },
    {
      inDialog: "payments-form",
      target: "payments-form-kind",
      side: "right",
      title: "Envío pagado o cobro a destino",
      description:
        "PREPAID: el remitente paga en origen. COLLECT: el destinatario paga al recibir. Un cobro a destino debe estar pagado antes de marcar el paquete como Entregado.",
    },
    {
      inDialog: "payments-form",
      target: "payments-form-method",
      side: "right",
      title: "Medio de pago y referencia",
      description:
        "Transferencia, pago móvil o efectivo. Con efectivo la referencia es opcional.",
    },
    {
      inDialog: "payments-form",
      target: "payments-form-order",
      side: "right",
      title: "Envío y saldo pendiente",
      description:
        "Al elegir un envío verás su saldo pendiente. Un pago no puede superarlo: el servidor lo rechaza.",
    },
    {
      inDialog: "payments-form",
      target: "payments-form-contact",
      side: "right",
      title: "Contacto",
      description: "La persona que paga. Todo pago pertenece a un contacto.",
    },
    {
      inDialog: "payments-form",
      target: "payments-form-amount",
      side: "right",
      title: "Monto en USD y Bs",
      description:
        "Escribe el monto en dólares; debajo ves su equivalente en bolívares con la tasa del día.",
    },
    {
      inDialog: "payments-form",
      target: "payments-form-save",
      side: "top",
      title: "Guardar",
      description:
        "Al pulsar «Registrar» el pago queda pendiente. Este recorrido no guarda nada: cerramos el formulario sin datos.",
    },
    {
      target: "payments-validate",
      side: "left",
      title: "Validar o rechazar",
      description:
        "Solo puedes validar o rechazar un pago mientras está pendiente. Después ya no cambia.",
    },
  ],
};
