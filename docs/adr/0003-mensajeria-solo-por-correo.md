# Mensajería solo por correo, con interruptor ENABLED_CHANNELS

Fecha: 2026-11-29 · Estado: aceptada

## Contexto
Las automatizaciones tenían pasos de WhatsApp, Instagram y Messenger. Esos canales exigen la API de Meta (cuenta de empresa, aprobación y plantillas), que el proyecto no puede obtener.

## Decisión
Solo el correo está habilitado. `ENABLED_CHANNELS = ["email"]` en `backend/src/features/Automations/engine/channels.ts` (y su espejo en `frontend/src/lib/automationSteps.ts`) decide qué pasos ofrece el editor y cuáles ejecuta el motor. El código de los otros canales se conserva; los pasos heredados se omiten sin generar fallos. No se integra la API de Meta.

## Consecuencias
- Reactivar un canal es agregarlo a las dos listas, más su proveedor real.
- La pantalla "Conversaciones" se muestra como "Correos enviados".
- El README aún menciona WhatsApp: está desactualizado.
- Hay dos copias de la lista (backend y frontend) que deben coincidir.

Referencia: commits `fadfb34` y `405a284`.
