# Tabla de transiciones del envío y reglas para completarlo

Fecha: 2026-11-29 · Estado: aceptada

## Contexto
El estado del envío era un campo libre: se podía pasar de Cancelado a Entregado o entregar sin pagar (commit `44dfa93`).

## Decisión
`ALLOWED_TRANSITIONS` en `Orders/order.service.ts` define los cambios permitidos; cualquier otro responde 409. CANCELLED y REFUNDED son finales; COMPLETED solo puede pasar a REFUNDED. Para marcar COMPLETED, todos los paquetes deben estar DELIVERED y el envío debe estar pagado: pagos aprobados que cubran el monto, o cada paquete con un cobro a destino aprobado o en efectivo. Origen y destino deben ser distintos y la llegada no puede ser anterior a la recepción. IN_REVIEW sigue en el enum pero no se ofrece en cambios nuevos.

## Consecuencias
- El frontend duplica la tabla (`ORDER_TRANSITIONS` en `lib/format.ts`) solo para mostrar opciones; la autoridad es el servidor.
- Quitar IN_REVIEW exigiría migrar datos existentes.

Referencia: `backend/src/features/Orders/order.service.ts`, `backend/src/__tests__/orders-status.test.ts`.
