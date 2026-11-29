# El historial de checkpoints solo se anexa

Fecha: 2026-11-29 · Estado: aceptada

## Contexto
Editar o borrar un movimiento reescribe el recorrido que ve el cliente y deja el estado del paquete sin respaldo (commit `2cf4831`).

## Decisión
Cada cambio de estado es una fila nueva en `package_events`; el paquete toma el estado del último checkpoint y la etapa del pipeline se sincroniza. Para enmendar un error se registra una corrección: un checkpoint con la nota "Corrección: …". La API sigue exponiendo `DELETE /packages/:id/events/:eventId`, pero solo para SUPERADMIN; el panel no la usa (solo existe en `frontend/src/api.ts`).

## Consecuencias
- Las automatizaciones de "entregado" se disparan solo al cambiar el estado, no en cada checkpoint.
- Un SUPERADMIN puede romper el principio; al borrar, el paquete vuelve al estado del checkpoint anterior.
- El recorrido puede contener estados contradictorios; la corrección los explica en lugar de ocultarlos.

Referencia: `backend/src/features/Packages/package.routes.ts`, `frontend/src/pages/PackageTrackingPage.tsx`.
