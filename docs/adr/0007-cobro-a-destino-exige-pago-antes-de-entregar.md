# El cobro a destino exige pago antes de entregar

Fecha: 2026-11-29 · Estado: aceptada

## Contexto
En COLLECT el destinatario paga al recibir. Si el paquete se marcaba entregado sin cobrar, el courier perdía el dinero y el dato quedaba incoherente (commit `2cf4831`).

## Decisión
Un paquete con alguna transacción COLLECT no pasa a DELIVERED, por checkpoint ni por edición, mientras no tenga un pago APROBADO o en EFECTIVO no rechazado. La regla vive en `assertCollectSettled` (`Packages/package.repository.ts`) y responde 409 con "Cobro a destino pendiente". Los pagos validan contra el saldo del envío y solo un pago PENDING cambia de estado.

## Consecuencias
- El efectivo se aprueba sin pasar por el banco, así que registrar efectivo desbloquea la entrega.
- La regla de completar un envío usa un criterio parecido pero no idéntico (ver Ambigüedades en `GLOSSARY.md`).
- La validación bancaria está simulada: aprueba si la referencia tiene 6 o más dígitos y el monto es mayor que 0.

Referencia: `backend/src/features/Payments/payment.service.ts`, `backend/src/__tests__/packages-rules.test.ts`.
