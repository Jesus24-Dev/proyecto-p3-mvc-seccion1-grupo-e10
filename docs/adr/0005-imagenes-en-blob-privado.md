# Fotos de paquetes en Vercel Blob privado, servidas por el backend

Fecha: 2026-11-29 · Estado: aceptada

## Contexto
Las fotos se guardaban como data-URI en la base de datos. Vercel no ofrece disco persistente y un blob público tiene una URL adivinable y permanente.

## Decisión
`POST /uploads/images` (solo personal) sube la foto a un store privado de Vercel Blob bajo `packages/` con sufijo aleatorio. Solo se acepta JPG, PNG o WEBP, verificado por los primeros bytes, hasta 16 MB. Se guarda la ruta `/uploads/images/<pathname>` en `packages.image_urls`. `GET /uploads/images/*` es pública a propósito (`<img>` no envía Bearer) y lee el blob; rechaza rutas que no empiecen por `packages/` o que contengan `..`.

## Consecuencias
- La URL real del blob no se expone; el nombre aleatorio es la única protección de lectura.
- Sin `BLOB_READ_WRITE_TOKEN`, subir responde 503.
- Las fotos nunca viajan por el rastreo público de paquetes; el enlace compartido de un envío sí muestra la primera foto de cada paquete.
- Migrar de almacén exige reescribir las rutas guardadas.

Referencia: `backend/src/features/Uploads/`, commits `2a71fbf` y `1ebc1eb`.
