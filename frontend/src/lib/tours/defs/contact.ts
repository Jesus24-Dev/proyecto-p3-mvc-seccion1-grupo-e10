import type { TourDef } from "../types";

export const contactTour: TourDef = {
  id: "contact",
  title: "Registrar un contacto",
  summary: "Crea la ficha de un remitente o destinatario.",
  minutes: 2,
  next: "order",
  requires: "nav-contacts",
  steps: [
    {
      route: "/admin/contacts",
      target: "contacts-new",
      opens: "contacts-form",
      side: "bottom",
      align: "end",
      nextLabel: "Abrir formulario",
      title: "Empieza aquí",
      description:
        "Un Contacto es la ficha de una persona que usa la red. Pulsa el botón para abrir el formulario (o pulsa «Abrir formulario»).",
    },
    {
      inDialog: "contacts-form",
      target: "contacts-form-email",
      side: "right",
      title: "Correo electrónico",
      description:
        "Es opcional. Si lo dejas vacío, el sistema crea uno interno. Con correo real, el contacto recibe sus avisos.",
    },
    {
      inDialog: "contacts-form",
      target: "contacts-form-agency",
      side: "right",
      title: "Todo contacto tiene agencia",
      description:
        "Un contacto siempre pertenece a una agencia. Si trabajas en una subcuenta, se propone esa agencia.",
    },
    {
      inDialog: "contacts-form",
      target: "contacts-form-name",
      side: "right",
      title: "Nombre y apellido",
      description: "Son los datos que verás al elegir al destinatario de un paquete.",
    },
    {
      inDialog: "contacts-form",
      target: "contacts-form-id",
      side: "right",
      title: "Cédula / RIF y teléfono",
      description:
        "Sirven para identificar a la persona al entregar el paquete y para contactarla.",
    },
    {
      inDialog: "contacts-form",
      target: "contacts-form-save",
      side: "top",
      title: "Guardar",
      description:
        "Al pulsar «Registrar contacto» se crea la ficha. Este recorrido no guarda nada: al seguir, cerramos el formulario sin datos.",
    },
    {
      target: "contacts-tags-col",
      side: "bottom",
      title: "Etiquetas",
      description:
        "Después de crear el contacto, agrega etiquetas desde esta columna para segmentarlo y activar automatizaciones.",
    },
  ],
};
