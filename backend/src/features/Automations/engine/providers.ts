// Proveedor de correo para el paso "enviar email". La interfaz permite
// sustituir el proveedor (p. ej. en pruebas) sin tocar el motor.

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

// Solo se admite correo (sin WhatsApp/Instagram/Messenger).
export type Channel = "send_email";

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
    // Los correos armados con el constructor de bloques ya traen su diseño.
    const isDesigned = isHtml === true && message.includes("<!--dr-blocks:");
    const html = isDesigned
      ? message
      : renderEmailLayout({
          preheader: finalSubject,
          bodyHtml: isHtml ? message : textToHtml(message),
          supportEmail: await getSupportEmail(),
        });
    const result = await sendEmail({ to, subject: finalSubject, html });
    if (!result.sent) {
      throw new Error("Resend rechazó el envío del correo.");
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
