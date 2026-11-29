import type { TourDef } from "../types";

export const welcomeTour: TourDef = {
  id: "welcome",
  title: "¿Qué es Dr Logistics?",
  summary: "Para qué sirve el panel y dónde está cada sección.",
  minutes: 2,
  next: "contact",
  steps: [
    {
      title: "Bienvenido a Dr Logistics",
      description:
        "Es el panel de una red courier: agencias (sedes) que se envían paquetes entre sí. Aquí coordinas todo, de la recepción a la entrega.",
    },
    {
      title: "Cómo se conecta todo",
      description:
        "Un Envío va de una agencia de origen a una de destino y lleva Paquetes para Contactos. Cada Paquete tiene su Guía, sus cobros, avisos por correo y un rastreo público sin datos personales.",
    },
    {
      target: "sidebar",
      layout: true,
      side: "right",
      title: "Menú de navegación",
      description:
        "Desde aquí llegas a cada sección. Está agrupado por operación, CRM y análisis.",
    },
    {
      target: "nav-orders",
      layout: true,
      side: "right",
      title: "Envíos",
      description:
        "Registra envíos con sus paquetes y cambia su estado hasta que quedan Completados.",
    },
    {
      target: "nav-pipeline",
      layout: true,
      side: "right",
      title: "Pipeline",
      description:
        "Mueve los paquetes entre Etapas con un arrastre y detecta cuáles se atrasan.",
    },
    {
      target: "nav-contacts",
      layout: true,
      side: "right",
      title: "Contactos",
      description:
        "Remitentes y destinatarios en un solo lugar, con su historial de paquetes y pagos.",
    },
    {
      target: "nav-automations",
      layout: true,
      side: "right",
      title: "Automatizaciones",
      description:
        "Avisos por correo automáticos cuando un paquete cambia de etapa.",
    },
    {
      target: "agency-switcher",
      layout: true,
      side: "bottom",
      title: "Subcuenta activa",
      description:
        "Cambia de agencia para ver solo sus datos, o elige todas las agencias para ver la red completa.",
    },
    {
      target: "tour-button",
      layout: true,
      side: "bottom",
      align: "end",
      title: "Centro de ayuda",
      description:
        "Aquí hay un recorrido por cada tarea: contactos, envíos, rastreo, pagos y avisos. Puedes repetir este cuando quieras.",
    },
  ],
};
