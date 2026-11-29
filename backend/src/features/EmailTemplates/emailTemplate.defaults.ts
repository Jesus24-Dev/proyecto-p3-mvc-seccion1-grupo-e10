// Plantillas transaccionales por defecto. El cuerpo es solo el contenido: el
// motor lo envuelve en la plantilla compartida (cabecera, pie y soporte).
// Variables admitidas: {{nombre}}, {{tracking}}, {{agencia}}, {{paquete}},
// {{estado_paquete}}, {{estado_envio}}.

const P = "margin:0 0 16px;font-size:15px;line-height:1.6;color:#2a2a33;";
const H = "margin:0 0 16px;font-size:22px;line-height:1.3;color:#111118;";

const p = (text: string) => `<p style="${P}">${text}</p>`;
const h = (text: string) => `<h2 style="${H}">${text}</h2>`;
// Recuadro con el código de seguimiento, bien visible.
const trackingBox = `<p style="margin:0 0 20px;padding:14px 18px;background:#fdf1f0;border-left:4px solid #e0564f;border-radius:6px;font-size:15px;line-height:1.6;color:#2a2a33;">Código de seguimiento<br><strong style="font-size:18px;letter-spacing:0.5px;color:#111118;">{{tracking}}</strong></p>`;

export type DefaultEmailTemplate = {
  name: string;
  subject: string;
  body: string;
};

export const defaultEmailTemplates: DefaultEmailTemplate[] = [
  {
    name: "Envío registrado",
    subject: "Registramos tu envío {{tracking}}",
    body:
      h("Hola {{nombre}}, recibimos tu envío") +
      p("Ya registramos tu paquete en {{agencia}}. Desde ahora puedes seguir cada paso con tu código de seguimiento.") +
      trackingBox +
      p("Te avisaremos por correo cuando salga hacia su destino."),
  },
  {
    name: "Paquete en tránsito",
    subject: "Tu paquete {{tracking}} va en camino",
    body:
      h("¡Tu paquete va en camino!") +
      p("Hola {{nombre}}, tu paquete ya salió de {{agencia}} y está en tránsito hacia su destino.") +
      trackingBox +
      p("Estado actual: <strong>{{estado_paquete}}</strong>."),
  },
  {
    name: "Disponible para retiro",
    subject: "Tu paquete {{tracking}} está listo para retirar",
    body:
      h("Tu paquete está listo para retirar") +
      p("Hola {{nombre}}, tu paquete llegó y te espera en {{agencia}}.") +
      trackingBox +
      p("Presenta tu documento de identidad y el código de seguimiento al retirarlo."),
  },
  {
    name: "Paquete entregado",
    subject: "Tu paquete {{tracking}} fue entregado",
    body:
      h("¡Paquete entregado!") +
      p("Hola {{nombre}}, te confirmamos que tu paquete fue entregado con éxito.") +
      trackingBox +
      p("Gracias por confiar en nosotros. Si algo no está bien, responde a este correo y lo resolvemos."),
  },
  {
    name: "Pago aprobado",
    subject: "Aprobamos tu pago, {{nombre}}",
    body:
      h("Pago aprobado") +
      p("Hola {{nombre}}, confirmamos que tu pago fue aprobado. Ya puedes seguir tu envío con tu código de seguimiento.") +
      trackingBox +
      p("Conserva este correo como comprobante."),
  },
  {
    name: "Bienvenida",
    subject: "¡Bienvenido a Dr-Logistics-CA, {{nombre}}!",
    body:
      h("¡Bienvenido, {{nombre}}!") +
      p("Gracias por confiar en Dr-Logistics-CA. Con tu cuenta puedes registrar envíos y rastrear tus paquetes en tiempo real con tu código de seguimiento.") +
      p("Estamos para ayudarte en cada paso del envío."),
  },
];

// Cuerpos de texto plano de versiones anteriores de la siembra: se mejoran
// automáticamente si nadie los editó.
export const LEGACY_SEED_BODIES: Record<string, string> = {
  Bienvenida:
    "Hola {{nombre}},\n\nGracias por confiar en Dr Logistics. Desde ahora podrás rastrear tus paquetes con tu código de seguimiento.\n\nUn saludo,\nEl equipo de Dr Logistics",
  "Paquete entregado":
    "Hola {{nombre}},\n\nTe confirmamos que tu paquete {{tracking}} fue entregado con éxito. ¡Gracias por elegirnos!\n\nDr Logistics",
};
