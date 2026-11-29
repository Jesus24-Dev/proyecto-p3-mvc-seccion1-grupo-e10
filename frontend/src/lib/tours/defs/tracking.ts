import type { TourDef } from "../types";

export const trackingTour: TourDef = {
  id: "tracking",
  title: "Seguir un paquete",
  summary: "Pipeline, recorrido, fotos, mapa y rastreo público.",
  minutes: 3,
  next: "payment",
  returnTo: "/admin/packages",
  requires: "nav-packages",
  steps: [
    {
      route: "/admin/packages",
      target: "package-code",
      side: "bottom",
      title: "Cada paquete tiene su guía",
      description:
        "En Paquetes ves todos los paquetes de la red. Pulsa la guía para abrir su ficha de seguimiento.",
    },
    {
      route: "/admin/pipeline",
      target: "pipeline-stage",
      side: "right",
      title: "Pipeline por etapas",
      description:
        "Cada columna es una Etapa. Puedes contraerlas con la flecha de su encabezado para ver más columnas a la vez.",
    },
    {
      target: "pipeline-card",
      side: "right",
      title: "Arrastra para mover",
      description:
        "Arrastra una tarjeta a otra etapa y el estado del paquete se actualiza. Púlsala para ver su detalle.",
    },
    {
      route: async (ctx) => {
        if (!ctx.pathname().startsWith("/admin/packages")) {
          await ctx.navigate("/admin/packages");
        }
        const link = await ctx.waitFor('[data-tour="package-code"] a', 6000);
        const href = link?.getAttribute("href") ?? null;
        if (href) ctx.vars.code = decodeURIComponent(href.split("/").pop() ?? "");
        return href;
      },
      target: "tracking-header",
      side: "bottom",
      title: "Ficha del paquete",
      description:
        "Aquí ves la guía, su estado actual y el destinatario. Todo el historial del paquete está en esta página.",
    },
    {
      target: "tracking-timeline",
      side: "right",
      title: "Recorrido",
      description:
        "Cada Checkpoint queda registrado y no se borra: el historial solo se agrega. Así se sabe quién movió el paquete y cuándo.",
    },
    {
      target: "tracking-correction",
      side: "bottom",
      title: "Registrar corrección",
      description:
        "Si un dato quedó mal, no se edita: se registra una corrección nueva y el error queda en el historial.",
    },
    {
      target: "tracking-photos",
      side: "top",
      title: "Fotos del paquete",
      description:
        "La evidencia del contenido o del estado. Púlsalas para ampliarlas y recorrerlas con las flechas.",
    },
    {
      target: "tracking-map",
      side: "left",
      title: "Mapa",
      description:
        "Dibuja la ruta entre agencias según los checkpoints que tienen ubicación.",
    },
    {
      route: "/admin/orders",
      target: "orders-share",
      side: "left",
      title: "Compartir un envío",
      description:
        "«Compartir» crea un enlace público del envío. Puedes revocarlo cuando quieras.",
    },
    {
      route: (ctx) =>
        ctx.vars.code ? `/tracking/${encodeURIComponent(ctx.vars.code)}` : null,
      target: "public-tracking-search",
      side: "bottom",
      title: "Rastreo público",
      description:
        "Cualquiera puede consultar una guía aquí, sin iniciar sesión y sin ver datos personales. Al terminar volvemos al panel.",
    },
  ],
};
