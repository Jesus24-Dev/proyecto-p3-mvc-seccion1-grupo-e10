# Backend por features con capas ruta, controlador, servicio y repositorio

Fecha: 2026-11-29 · Estado: aceptada

## Contexto
El proyecto es universitario (MVC, Sección 1) y se evalúa por su arquitectura. Express, Prisma y PostgreSQL ofrecen mucha libertad; sin una regla, la lógica acaba en las rutas.

## Decisión
Cada módulo vive en `backend/src/features/<Nombre>/` con `*.routes.ts`, `*.controller.ts`, `*.service.ts`, `*.repository.ts`, `*.schema.ts` y `*.types.ts`. La ruta solo enruta y valida, el controlador traduce HTTP, el servicio guarda las reglas de negocio y el repositorio es el único que toca Prisma. Las transiciones de estado, el cobro a destino y el bloqueo de pagos PENDING viven en el servicio, nunca en la ruta ni en el frontend.

## Consecuencias
- Una regla nueva tiene un solo lugar y una sola prueba.
- Los servicios mapean errores de Prisma (P2025 a 404, P2003 a 409/400); el resto va al `errorHandler`.
- `tsx watch` no detecta una carpeta de feature nueva: reiniciar el backend al crearla.

Referencia: `CODING_STANDARDS.md`, `backend/src/features/Orders/`, `backend/src/features/Packages/`.
