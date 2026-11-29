import type { TourDef } from "../types";

export const orderTour: TourDef = {
  id: "order",
  title: "Registrar un envío y ligar paquetes a un contacto",
  summary: "Crea un envío entre agencias con sus paquetes.",
  minutes: 3,
  next: "tracking",
  requires: "nav-orders",
  steps: [
    {
      route: "/admin/orders",
      target: "orders-new",
      opens: "orders-form",
      side: "bottom",
      align: "end",
      nextLabel: "Abrir formulario",
      title: "Registrar envío",
      description:
        "Un Envío traslada paquetes de una agencia a otra. Pulsa el botón para abrir el formulario (o «Abrir formulario»).",
    },
    {
      inDialog: "orders-form",
      target: "orders-form-route",
      side: "right",
      title: "Origen y destino",
      description:
        "Elige las dos agencias del envío. Solo aparecen agencias activas: una inactiva no puede ser origen ni destino.",
    },
    {
      inDialog: "orders-form",
      target: "orders-form-packages",
      side: "right",
      title: "Paquetes del envío",
      description:
        "Todo envío lleva al menos un paquete. Usa «Añadir paquete» para sumar más; el envío y sus paquetes se guardan juntos.",
    },
    {
      inDialog: "orders-form",
      target: "orders-form-package-row",
      side: "right",
      title: "Descripción y peso",
      description:
        "Describe qué viaja y cuánto pesa. Un nombre claro ayuda a ubicarlo después.",
    },
    {
      inDialog: "orders-form",
      target: "orders-form-recipient",
      side: "right",
      title: "Destinatario: el contacto del paquete",
      description:
        "Así se liga un Paquete a un Contacto. Si no aparece, primero regístralo en Contactos.",
    },
    {
      inDialog: "orders-form",
      target: "orders-form-save",
      side: "top",
      title: "Guardar el envío",
      description:
        "El envío puede pagarse en origen (PREPAID) o con cobro a destino (COLLECT); el pago se registra en Pagos. Este recorrido no guarda nada.",
    },
    {
      route: "/admin/packages",
      target: "package-code",
      side: "bottom",
      title: "Aquí aparece la guía",
      description:
        "Cada paquete recibe una Guía (código de rastreo). Cópiala con el ícono para compartirla con el destinatario.",
    },
  ],
};
