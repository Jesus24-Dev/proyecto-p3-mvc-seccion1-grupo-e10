# Nombres de dominio en la interfaz: Pagos, Operador de sede y Completado

Fecha: 2026-11-29 · Estado: aceptada

## Contexto
El glosario tenía tres ambigüedades. El menú decía "Transacciones", el rol `DISTRIBUTOR` se leía como "Distribuidor" (y se confundía con repartidor), y el estado de envío `COMPLETED` y el de paquete `DELIVERED` se llamaban igual ("Entregado").

## Decisión
- Los pagos de los clientes se llaman "Pagos" (singular "Pago") en la interfaz. El código no cambia: tabla `transactions`, API `payments`.
- El rol `DISTRIBUTOR` se muestra como "Operador de sede". El valor del enum no cambia.
- El estado de envío `COMPLETED` se muestra como "Completado". El estado de paquete `DELIVERED` sigue como "Entregado".

Referencia: `frontend/src/components/layout/AppLayout.tsx`, `frontend/src/lib/roles.ts`, `frontend/src/lib/format.ts`, `GLOSSARY.md`.

## Consecuencias
- Las etiquetas de la interfaz cambian. Los nombres del código y de la base de datos no cambian.
- Las páginas y los reportes que aún dicen "Transacciones" o "Distribuidor" deben corregirse por separado.
- Un envío nunca usa "Entregado" en la interfaz; usa "Completado".
