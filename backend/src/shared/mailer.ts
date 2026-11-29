// Envío de correos. Usa Resend si RESEND_API_KEY está definido; si no, "simula"
// el envío registrándolo en consola (útil en desarrollo sin credenciales).
//
// Variables de entorno:
//   RESEND_API_KEY  Clave de API de Resend (si falta, se simula el envío).
//   RESEND_FROM     Remitente, p. ej. "Dr Logistics <no-reply@tudominio.com>".

import { BRAND_NAME, injectSupportEmail, renderEmailLayout } from "./emailLayout.js";

const BRAND = BRAND_NAME;

type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
};

export type EmailResult = {
  sent: boolean;
  simulated: boolean;
  /** Motivo del rechazo (código HTTP y mensaje de Resend); sin clave ni payload. */
  error?: string;
};

// Extrae el mensaje del error de Resend (`{ message }`) sin exponer el resto.
function resendErrorMessage(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as { message?: unknown; error?: unknown };
    if (typeof parsed.message === "string" && parsed.message.trim()) {
      return parsed.message.trim();
    }
    if (typeof parsed.error === "string" && parsed.error.trim()) {
      return parsed.error.trim();
    }
  } catch {
    // Respuesta que no es JSON: se usa el texto recortado.
  }
  return raw.trim().slice(0, 200);
}

// Modo demo: no hay RESEND_API_KEY, así que el correo se simula. Solo en este
// modo los endpoints públicos pueden devolver tokens en la respuesta.
export function isMailSimulated(): boolean {
  return !process.env.RESEND_API_KEY?.trim();
}

// Correo de soporte de la configuración del sistema (si existe).
export async function getSupportEmail(): Promise<string | null> {
  try {
    const { prisma } = await import("../database/prisma");
    const config = await prisma.system_config.findUnique({
      where: { id: "singleton" },
      select: { support_email: true },
    });
    return config?.support_email?.trim() || null;
  } catch {
    return null;
  }
}

export async function sendEmail(input: SendEmailInput): Promise<EmailResult> {
  const supportEmail = await getSupportEmail();
  if (supportEmail) {
    input = { ...input, html: injectSupportEmail(input.html, supportEmail) };
  }
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.RESEND_FROM?.trim() || `${BRAND} <onboarding@resend.dev>`;

  if (!apiKey) {
    // Sin clave: registro simulado para desarrollo.
    console.log(
      `[mailer] (simulado) → ${input.to} · "${input.subject}"\n` +
        `[mailer] define RESEND_API_KEY para enviar de verdad.`,
    );
    return { sent: true, simulated: true };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: input.to,
        subject: input.subject,
        html: input.html,
      }),
    });
    if (!response.ok) {
      const detail = await response.text();
      console.error(`[mailer] Resend respondió ${response.status}: ${detail}`);
      const reason = resendErrorMessage(detail);
      return {
        sent: false,
        simulated: false,
        error: `Resend rechazó el envío (${response.status})${reason ? `: ${reason}` : "."}`,
      };
    }
    return { sent: true, simulated: false };
  } catch (error) {
    console.error("[mailer] Error enviando con Resend:", error);
    return { sent: false, simulated: false };
  }
}

function actionEmail(options: {
  subject: string;
  preheader: string;
  heading: string;
  intro: string;
  buttonLabel: string;
  buttonUrl: string;
  footnote: string;
}): { subject: string; html: string } {
  return {
    subject: options.subject,
    html: renderEmailLayout({
      preheader: options.preheader,
      heading: options.heading,
      bodyHtml: `<p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#2a2a33;">${options.intro}</p>`,
      cta: { label: options.buttonLabel, url: options.buttonUrl },
      footnote: options.footnote,
    }),
  };
}

export function magicLinkEmail(url: string): { subject: string; html: string } {
  return actionEmail({
    subject: `Tu enlace para entrar a ${BRAND}`,
    preheader: "Tu enlace de acceso caduca en 15 minutos.",
    heading: "Inicia sesión sin contraseña",
    intro:
      "Toca el botón para entrar a tu panel de operaciones. El enlace caduca en 15 minutos y solo puede usarse una vez.",
    buttonLabel: "Entrar a mi cuenta",
    buttonUrl: url,
    footnote:
      "Si no solicitaste este enlace, puedes ignorar este correo; tu cuenta sigue segura.",
  });
}

export function resetPasswordEmail(url: string): {
  subject: string;
  html: string;
} {
  return actionEmail({
    subject: `Restablece tu contraseña de ${BRAND}`,
    preheader: "Elige una nueva contraseña. El enlace caduca en 1 hora.",
    heading: "Restablece tu contraseña",
    intro:
      "Recibimos una solicitud para cambiar tu contraseña. Toca el botón para elegir una nueva. El enlace caduca en 1 hora.",
    buttonLabel: "Crear nueva contraseña",
    buttonUrl: url,
    footnote:
      "Si no solicitaste este cambio, ignora este correo y tu contraseña actual seguirá funcionando.",
  });
}

export function verificationEmail(url: string): {
  subject: string;
  html: string;
} {
  return actionEmail({
    subject: `Verifica tu correo en ${BRAND}`,
    preheader: "Confirma tu correo para activar tu cuenta.",
    heading: "Confirma tu correo",
    intro:
      "¡Bienvenido! Confirma tu dirección de correo para activar tu cuenta y empezar a operar.",
    buttonLabel: "Verificar mi correo",
    buttonUrl: url,
    footnote: "Si no creaste esta cuenta, puedes ignorar este correo sin problema.",
  });
}
