// Proveedor de mensajería de los pasos de envío. Hoy solo el correo tiene
// integración real (Resend); WhatsApp, Instagram y Messenger se rechazan con
// NoProviderError hasta conectar la API de Meta. La interfaz permite sustituir
// el proveedor (p. ej. en pruebas) sin tocar el motor.

import { getSupportEmail, sendEmail } from "../../../shared/mailer.js";
import {
  BRAND_NAME,
  renderEmailLayout,
  textToHtml,
} from "../../../shared/emailLayout.js";

export class NoProviderError extends Error {
  constructor(channel: string) {
    super(`Canal "${channel}" sin proveedor configurado.`);
    this.name = "NoProviderError";
  }
}

// Canales soportados por el proveedor (cuáles están habilitados: ./channels.ts).
export type Channel =
  | "send_whatsapp"
  | "send_instagram"
  | "send_messenger"
  | "send_email";

export interface MessageProvider {
  send(input: {
    channel: Channel;
    to: string;
    subject?: string;
    message: string;
    /** El mensaje ya es HTML seguro (plantilla); no se escapa. */
    isHtml?: boolean;
  }): Promise<{ detail: string }>;
}

// HTML final de un correo: las plantillas del constructor de bloques ya traen
// su diseño; el resto se inserta en la plantilla compartida. La usan el envío
// real y la vista previa de "Probar este paso" para que ambos coincidan.
export async function renderEmailHtml(input: {
  subject: string;
  message: string;
  isHtml?: boolean | undefined;
}): Promise<string> {
  const { subject, message, isHtml } = input;
  const isDesigned = isHtml === true && message.includes("<!--dr-blocks:");
  if (isDesigned) {
    return message;
  }
  return renderEmailLayout({
    preheader: subject,
    bodyHtml: isHtml ? message : textToHtml(message),
    supportEmail: await getSupportEmail(),
  });
}

// Proveedor por defecto: el correo se envía con Resend (mailer) dentro de la
// plantilla compartida. El texto del mensaje se escapa antes de insertarlo.
class DefaultProvider implements MessageProvider {
  async send({
    channel,
    to,
    subject,
    message,
    isHtml,
  }: {
    channel: Channel;
    to: string;
    subject?: string;
    message: string;
    isHtml?: boolean;
  }): Promise<{ detail: string }> {
    if (channel !== "send_email") {
      throw new NoProviderError(channel);
    }
    if (!to.trim()) {
      throw new Error("El contacto no tiene un correo para enviarle el email.");
    }
    const finalSubject = subject?.trim() || `Mensaje de ${BRAND_NAME}`;
    const html = await renderEmailHtml({ subject: finalSubject, message, isHtml });
    const result = await sendEmail({ to, subject: finalSubject, html });
    if (!result.sent) {
      throw new Error(result.error ?? "Resend rechazó el envío del correo.");
    }
    return {
      detail: result.simulated
        ? `Email simulado a ${to} (define RESEND_API_KEY para enviar)`
        : `Email enviado a ${to} vía Resend`,
    };
  }
}

let provider: MessageProvider = new DefaultProvider();

export function getMessageProvider(): MessageProvider {
  return provider;
}

// Punto de extensión para conectar un proveedor real más adelante.
export function setMessageProvider(next: MessageProvider): void {
  provider = next;
}
