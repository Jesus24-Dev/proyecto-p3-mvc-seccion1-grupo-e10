import type { TourDef } from "../types";

export const automationTour: TourDef = {
  id: "automation",
  title: "Avisos por correo (automatizaciones)",
  summary: "Flujos que avisan a tus contactos por correo.",
  minutes: 3,
  requires: "nav-automations",
  returnTo: "/admin/automations",
  steps: [
    {
      route: "/admin/automations",
      target: "automations-new",
      side: "bottom",
      align: "end",
      title: "Automatizaciones",
      description:
        "Un flujo avisa por correo cuando pasa algo, por ejemplo cuando un paquete cambia de etapa. Solo envía correos electrónicos.",
    },
    {
      target: "automation-row",
      side: "bottom",
      title: "Tus flujos",
      description:
        "Cada fila es un flujo. Actívalo o páusalo con el interruptor y ábrelo para editarlo.",
    },
    {
      route: async (ctx) => {
        const row = await ctx.waitFor("[data-automation-id]", 4000);
        const id = row?.getAttribute("data-automation-id");
        return id ? `/admin/automations/editor/${id}` : null;
      },
      target: "node-trigger",
      side: "right",
      title: "El disparador",
      description:
        "Es el evento que inicia el flujo, por ejemplo «cambia la etapa del paquete». Todo flujo empieza con uno.",
    },
    {
      target: "node-step",
      side: "right",
      title: "Pasos y «Probar este paso»",
      description:
        "Después del disparador van los pasos: esperas, correos y etiquetas. Pasa el cursor sobre un paso y usa el matraz para probar solo ese paso con un contacto.",
    },
    {
      target: "editor-autosave",
      side: "bottom",
      title: "Autoguardado",
      description:
        "Los cambios se guardan solos unos segundos después de editar. Aquí ves si ya está guardado.",
    },
    {
      target: "editor-tab-live",
      side: "bottom",
      title: "En vivo",
      description:
        "Mira qué contactos están en cada paso mientras el flujo corre.",
    },
    {
      target: "editor-run",
      side: "bottom",
      title: "Ejecutar",
      description:
        "Lanza el flujo con un contacto y síguelo paso a paso. Al terminar volvemos a la lista.",
    },
  ],
};
