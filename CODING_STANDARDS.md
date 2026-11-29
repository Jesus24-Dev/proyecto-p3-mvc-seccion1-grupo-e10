# Estándares de código (guía para el revisor)

Solo juicios que un linter no ve. Backend: `backend/src/features/*`.
Referencia viva: `Orders` y `Packages`.

## Alcance por agencia
- **Lecturas:** listas y `getById` usan `resolveAgencyScope`; un `getById` fuera de alcance responde 404, no 403.
  Por qué: un 403 confirma que el recurso existe en otra subcuenta.
  Ref: `features/Auth/agencyScope.ts`, `Orders/order.service.ts`.
- **Escrituras:** antes de crear, actualizar o borrar, `resolveWriteScope` + `scopeAllowsAgency` (o `scopeAllowsAnyAgency` en envíos).
  Por qué: el alcance de lectura ignora agencias inactivas; el de escritura no debe.
  Ref: `Packages/package.service.ts`.

## Auditoría
- Todo create/update/delete de una entidad de negocio llama a `recordAudit` con `agency_id` (null solo si es de la red).
  Por qué: la bitácora se filtra por subcuenta; sin `agency_id` el registro queda invisible.
  Ref: `Audit/audit.helper.ts`, `__tests__/agency-audit.test.ts`.

## Errores
- Los servicios no tragan errores de Prisma: P2025 → 404, P2003 → 409; el resto se propaga al `errorHandler`.
  Por qué: un `catch` vacío convierte un fallo real en un 200 falso.
  Ref: `Payments/payment.service.ts`, `shared/errorHandler.ts`.
- Nunca devolver `error.message` ni `stack` al cliente; mensajes fijos en español.
  Por qué: filtran nombres de tablas, rutas y SQL.

## Reglas de negocio en servicios
- Transiciones de estado del envío, cobro a destino (COLLECT) y bloqueo de pagos PENDING viven en el servicio, nunca en controller, ruta o frontend.
  Por qué: el frontend es evitable; un solo lugar evita que dos rutas diverjan.
  Ref: `Orders/order.service.ts` (`ALLOWED_TRANSITIONS`), `Payments/payment.service.ts`.

## Endpoints públicos
- Sin PII (nombre, correo, teléfono, montos del contacto) y sin ID internos adivinables.
  Por qué: no hay token; cualquiera con el enlace lee la respuesta.
  Ref: `Tracking/tracking.routes.ts`, `__tests__/tracking.test.ts`.
- Una ruta nueva sin auth debe añadirse a la lista de `__tests__/route-inventory.test.ts` con su motivo; el revisor cuestiona cada entrada.

## Pruebas
- Usar `__tests__/helpers/` (`auth`, `prisma`, `scope`, `engine`); no reescribir `jwt.sign` ni mocks de alcance.
  Por qué: un cambio en auth o alcance se arregla en un sitio.
- Toda regla de negocio o de alcance nueva trae su prueba, incluido el caso negativo (fuera de alcance, estado no permitido).
- Verificar con `npm test && npx tsc --noEmit -p .` en `backend/`.

## Tablas del panel
- Toda tabla de datos usa la barra común de filtros (`TableFilters` + `useTableFilters`) con búsqueda y filtros por categoría, y tiene paginación (`TablePagination`). Orden antes de paginar.
  Por qué: regla del dueño del producto; las listas crecen y deben poder acotarse igual en todas las pantallas.
  Ref: `frontend/src/components/shared/TableFilters.tsx`, `frontend/src/pages/OrdersPage.tsx`.
- Los textos de la UI siguen `GLOSSARY.md` (p. ej. "Pagos", "Operador de sede", envío "Completado").
