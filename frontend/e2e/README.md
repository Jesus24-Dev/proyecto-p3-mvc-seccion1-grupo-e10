# Prueba de humo E2E (Playwright)

Requiere el stack en ejecución: `docker compose up -d` (API en el puerto 3001) y `npm run dev` (http://127.0.0.1:5173).
También requiere datos de prueba cargados (usuario admin y al menos un paquete con foto).

Primera vez: `npm run test:e2e:install` (instala Chromium).

Ejecutar: `npm run test:e2e`. Variables opcionales: `BASE_URL`, `E2E_EMAIL`, `E2E_PASSWORD`.

El script recorre el login, el recorrido guiado, las rutas de administración, el detalle de pedidos y paquetes, el seguimiento público, el modo oscuro y el diálogo de compartir (revoca el enlace que abre).

Capturas de pantalla: `e2e/output/` (ignorado por git).

Código de salida 1 si hay un paso fallido, una respuesta 5xx o un error de página.

No forma parte del CI: necesita el stack en ejecución y datos sembrados.
