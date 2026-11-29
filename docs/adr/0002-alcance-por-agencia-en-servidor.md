# El alcance por agencia se aplica en el servidor

Fecha: 2026-11-29 · Estado: aceptada

## Contexto
Cada agencia es una subcuenta. Al principio el filtro por agencia era solo de interfaz: un administrador de sede podía pedir datos de otra sede con la API (commits `6b9f0e2`, `ec5defa`).

## Decisión
El servidor calcula dos alcances en `features/Auth/agencyScope.ts`. El de lectura (`resolveAgencyScope`) respeta la cabecera `X-Active-Agency`; ADMIN y SUPERADMIN ven todo y el resto ve sus membresías. El de escritura (`resolveWriteScope`) ignora la subcuenta activa y se valida con `scopeAllowsAgency` (o `scopeAllowsAnyAgency` en envíos, que tienen origen y destino). Un `getById` fuera de alcance responde 404, no 403, para no confirmar que el recurso existe.

## Consecuencias
- Los repositorios reciben un `AgencyScope`; toda ruta nueva con datos por agencia debe usarlo y traer prueba de caso negativo.
- El alcance de lectura ignora agencias inactivas; el de escritura no.
- Cambiar el rol de un usuario exige que renueve su sesión (el token lleva el rol).
- Las acciones de auditoría llevan `agency_id` para filtrarse por subcuenta.

Referencia: `backend/src/features/Auth/agencyScope.ts`, `CODING_STANDARDS.md`.
