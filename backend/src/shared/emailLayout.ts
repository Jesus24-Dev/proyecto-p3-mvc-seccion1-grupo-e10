// Plantilla HTML compartida de los correos transaccionales: tablas + CSS en
// línea (compatible con Gmail/Outlook), 600 px, cabecera de marca, preheader y
// pie con el correo de soporte. La réplica del frontend vive en
// frontend/src/lib/emailLayout.ts; mantén ambas sincronizadas.

export const BRAND_NAME = "Dr-Logistics-CA";
const ACCENT = "#e0564f";
const FONT =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Texto plano -> párrafos HTML (escapado; los saltos de línea se conservan).
export function textToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .filter((block) => block.trim().length > 0)
    .map(
      (block) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#2a2a33;">${escapeHtml(block).replace(/\n/g, "<br>")}</p>`,
    )
    .join("");
}

export type EmailLayoutInput = {
  /** Texto oculto que se ve como vista previa en la bandeja de entrada. */
  preheader?: string;
  heading?: string;
  /** HTML ya seguro (usa textToHtml/escapeHtml para el texto). */
  bodyHtml: string;
  cta?: { label: string; url: string };
  /** Texto pequeño bajo el contenido (p. ej. aviso de seguridad). */
  footnote?: string;
  supportEmail?: string | null;
};

export function renderEmailLayout(input: EmailLayoutInput): string {
  const { preheader, heading, bodyHtml, cta, footnote, supportEmail } = input;
  const safeUrl = cta ? escapeHtml(cta.url) : "";
  const support = supportEmail?.trim()
    ? `¿Necesitas ayuda? Escríbenos a <a href="mailto:${escapeHtml(supportEmail.trim())}" style="color:${ACCENT};text-decoration:none;">${escapeHtml(supportEmail.trim())}</a>.`
    : "¿Necesitas ayuda? Responde a este correo y te atenderemos.";
  // Marcas para que sendEmail pueda sustituir el aviso genérico por el correo
  // de soporte configurado cuando quien llama no lo conoce.
  const supportBlock = `<!--support-start-->${support}<!--support-end-->`;

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>${BRAND_NAME}</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;">
${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f3f4f6;font-size:1px;line-height:1px;">${escapeHtml(preheader)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3f4f6;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;font-family:${FONT};">
<tr><td style="background:${ACCENT};padding:22px 32px;font-family:${FONT};font-size:20px;font-weight:700;color:#ffffff;letter-spacing:0.3px;">${BRAND_NAME}</td></tr>
<tr><td style="padding:32px 32px 8px;font-family:${FONT};">
${heading ? `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#111118;">${escapeHtml(heading)}</h1>` : ""}
${bodyHtml}
</td></tr>
${
  cta
    ? `<tr><td align="center" style="padding:8px 32px 8px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="${ACCENT}" style="border-radius:8px;"><a href="${safeUrl}" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">${escapeHtml(cta.label)}</a></td></tr></table>
</td></tr>
<tr><td style="padding:12px 32px 0;font-family:${FONT};font-size:12px;line-height:1.6;color:#6b6b78;">Si el botón no funciona, copia y pega este enlace:<br><a href="${safeUrl}" style="color:${ACCENT};word-break:break-all;">${safeUrl}</a></td></tr>`
    : ""
}
${footnote ? `<tr><td style="padding:16px 32px 0;font-family:${FONT};font-size:12px;line-height:1.6;color:#6b6b78;">${escapeHtml(footnote)}</td></tr>` : ""}
<tr><td style="padding:24px 32px 28px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:1px solid #e5e7eb;padding-top:16px;font-family:${FONT};font-size:12px;line-height:1.6;color:#6b6b78;">${supportBlock}<br>© ${BRAND_NAME}</td></tr></table></td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

// Sustituye el aviso genérico de ayuda por el correo de soporte configurado.
export function injectSupportEmail(html: string, supportEmail: string): string {
  const email = supportEmail.trim();
  if (!email) return html;
  const block = `¿Necesitas ayuda? Escríbenos a <a href="mailto:${escapeHtml(email)}" style="color:${ACCENT};text-decoration:none;">${escapeHtml(email)}</a>.`;
  return html.replace(
    /<!--support-start-->[\s\S]*?<!--support-end-->/,
    `<!--support-start-->${block}<!--support-end-->`,
  );
}
