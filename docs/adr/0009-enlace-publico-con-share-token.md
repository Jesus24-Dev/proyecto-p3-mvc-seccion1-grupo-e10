# Enlace público de envío con token revocable y sin datos personales

Fecha: 2026-11-29 · Estado: aceptada

## Contexto
El personal quiere compartir el avance de un envío con el cliente sin darle una cuenta ni exponer el panel (commit `e407c63`). El ID del envío es un UUID interno y no debe usarse como llave pública.

## Decisión
Cada envío puede tener un `share_token` aleatorio de 16 bytes en hexadecimal, único y creado a petición (idempotente). La URL pública es `/envio/<token>`, servida por `GET /tracking/orders/:token`. El personal puede revocarlo (`share_token = null`). La respuesta incluye estado, fechas, agencias y paquetes con su último checkpoint, y excluye nombre, correo, teléfono, montos e IDs internos. Token desconocido, revocado, demasiado largo o con caracteres de control responde 404.

## Consecuencias
- Quien tenga el enlace ve el envío hasta que se revoque; no hay caducidad.
- Toda ruta pública nueva debe añadirse a `__tests__/route-inventory.test.ts` con su motivo.
- El rastreo por guía (`/tracking/:code`) tampoco revela datos del contacto.

Referencia: `backend/src/features/Orders/order.service.ts` (`getPublicByToken`), `backend/src/features/Tracking/tracking.routes.ts`.
