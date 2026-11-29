# Guion de demostración (~10 min)

Dr-Logistics-CA, demo en vivo en local. Frontend: http://127.0.0.1:5173. Backend en Docker: puerto 3001. Usuario: `admin@drlogistics.local` / `Admin123*`.

## Antes de empezar

- [ ] `docker compose up -d` (db + API) y espera a que el backend responda en `http://localhost:3001`.
- [ ] `cd frontend && npm run dev`.
- [ ] Sesión iniciada en el panel como administrador.
- [ ] Hay al menos un contacto y dos agencias creados.
- [ ] Una foto pequeña (JPG/PNG) lista en el escritorio y `BLOB_READ_WRITE_TOKEN` definido en `backend/.env`.
- [ ] Docker con memoria suficiente: si la base de datos se cae por falta de memoria (exit 137), ver "Si algo falla".

## Pasos

1. **Login y dashboard.** Entra en `/` con las credenciales; llegas a **Inicio**. Di: "Estas son las métricas de la red: envíos, agencias y montos."
2. **Selector de agencia (subcuenta).** En la barra superior abre el selector de agencia y elige una sede. Di: "Cada agencia es una subcuenta y acota los datos del panel."
3. **Crear un envío con paquetes.** Menú **Envíos** > **Registrar envío**; completa cliente, agencias, y pulsa **Añadir paquete**. Di: "El envío y sus paquetes se crean en una sola transacción."
4. **Cambiar su estado.** En la fila del envío pulsa el lápiz (**Editar envío**) y cambia **Estado**; guarda. Di: "Los nueve estados del ciclo de vida quedan registrados."
5. **Subir foto de un paquete.** Menú **Paquetes** > editar el paquete > **Fotos del paquete** > **Añadir**. Di: "La foto va a un almacén privado de Vercel Blob y el backend la sirve en `/uploads/images/*`."
6. **Rastreo público.** Copia la guía y abre `/tracking?envio_id=<guía>` en una ventana privada. Di: "Cualquiera puede rastrear, pero no se muestra ningún dato personal."
7. **Pipeline.** Menú **Pipeline**; arrastra un paquete a otra etapa. Di: "Mover la tarjeta actualiza el estado del paquete."
8. **Automatizaciones.** Menú **Automatizaciones**; abre un flujo y pulsa **Ejecutar** > **Ejecutar y ver en vivo**. Di: "El editor visual ejecuta el flujo y muestra cada paso."
9. **Auditoría.** Menú **Auditoría**; filtra con **Filtrar por subcuenta**. Di: "Cada acción queda atribuida a una subcuenta."
10. **Diagramas.** Menú **Diagrama del modelo**; alterna entre entidad-relación y **Componentes**. Di: "Es documentación viva de datos y arquitectura."
11. **Calidad.** Muestra el PDF "Plan de Pruebas de Regresion - Dr-Logistics-CA.pdf" y ejecuta `cd backend && npm test`. Di: "Las pruebas automáticas cubren permisos, errores, rastreo y seed."

## Si algo falla

- **API no responde:** `docker compose restart backend`.
- **Base de datos caída (OOM, exit 137):** `docker compose up -d db`, luego reinicia el backend.
- **Cambió un rol o falta un permiso:** cierra sesión y vuelve a entrar para renovar el token.
- **Sin datos:** el seed solo corre con la base vacía; `SEED_FORCE=1` fuerza el seed completo y restablece cuentas de prueba, úsalo solo con una base vacía o de prueba.
