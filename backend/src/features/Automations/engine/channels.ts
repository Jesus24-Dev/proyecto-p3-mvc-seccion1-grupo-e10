// Canales de mensajería habilitados. Hoy solo hay correo; el código de
// WhatsApp, Instagram y Messenger sigue en el proyecto y se reactiva con un
// solo cambio: agregar el canal a ENABLED_CHANNELS.
export type ChannelId = "email" | "whatsapp" | "instagram" | "messenger";

// WhatsApp, Instagram y Messenger desactivados: requieren la API de Meta.
export const ENABLED_CHANNELS: readonly ChannelId[] = ["email"];

// Tipo de paso que corresponde a cada canal.
export const CHANNEL_STEP_KIND = {
  email: "send_email",
  whatsapp: "send_whatsapp",
  instagram: "send_instagram",
  messenger: "send_messenger",
} as const satisfies Record<ChannelId, string>;

export type ChannelStepKind = (typeof CHANNEL_STEP_KIND)[ChannelId];
export type MessagingStepKind = Exclude<ChannelStepKind, "send_email">;

export const ALL_CHANNEL_STEP_KINDS = Object.values(
  CHANNEL_STEP_KIND,
) as [ChannelStepKind, ...ChannelStepKind[]];

export function isChannelStepEnabled(kind: string): boolean {
  return ENABLED_CHANNELS.some((channel) => CHANNEL_STEP_KIND[channel] === kind);
}

// Pasos de mensajería (no correo) que están habilitados ahora.
export function enabledMessagingKinds(): MessagingStepKind[] {
  return ENABLED_CHANNELS.filter((channel) => channel !== "email").map(
    (channel) => CHANNEL_STEP_KIND[channel] as MessagingStepKind,
  );
}
