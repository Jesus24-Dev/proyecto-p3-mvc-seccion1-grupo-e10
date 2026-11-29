![sistema-domesa](image.png)

# Dr-Logistics-CA

Sistema de gestión logística, pagos y clientes para una red courier (inspirado en operadores venezolanos como Domesa, Zoom y MRW). Proyecto universitario de la unidad curricular Programación 3 — Sección 1, Grupo E10.

Aplicación dividida en dos partes:

- `backend/`: API en Express + TypeScript + Prisma + PostgreSQL, organizada por features bajo el patrón MVC/por capas.
- `frontend/`: panel administrativo en React + Vite + Tailwind + shadcn/ui con dashboard de métricas y CRUDs de usuarios, agencias, envíos y contactos.

## Alcance del proyecto

El equipo optó por la alternativa de **proyecto mínimo/funcional aplicando MVC**: en lugar de refactorizar un sistema existente, se desarrolló desde cero un sistema operativo completo. El sistema contempla los actores del ecosistema courier (clientes y personal administrativo); esta entrega implementa la rebanada del **Personal Administrativo**: autenticación, gestión de usuarios, agencias, órdenes de envío e información de contacto.

Los módulos desarrollados bajo MVC/capas son: **Auth**, **Users**, **UsersInformation**, **Agencies**, **Orders**, **Packages**, **Memberships** y **Automations**.

## Arquitectura MVC aplicada

Cada feature del backend sigue el mismo flujo de capas:

```text
Petición HTTP
  → Ruta (feature.routes.ts): recibe la petición, aplica middleware de
    autenticación (requireAdmin) y validación de esquema (Zod).
  → Controlador (feature.controller.ts): coordina la petición y arma la
    respuesta HTTP (códigos de estado, mensajes de error).
  → Servicio (feature.service.ts): concentra la lógica de negocio
    (hashing de contraseñas, firma de JWT, reglas y errores de dominio).
  → Repositorio (feature.repository.ts): encapsula el acceso a datos
    mediante Prisma (el "modelo").
  → Base de datos (PostgreSQL) y de vuelta: respuesta JSON al cliente.
```

El backend separa la aplicación de su arranque: `src/app.ts` crea y exporta la app de Express (la usan los tests con supertest) y `src/index.ts` inicia el planificador de automatizaciones y escucha en el puerto.

**Errores**: un manejador global (`src/shared/errorHandler.ts`) responde siempre en JSON con mensajes en español y sin exponer el stack; las rutas inexistentes devuelven 404 en JSON.

**Permisos en el servidor**: el middleware `requireNetworkAdmin` restringe las operaciones de red a administradores de red, y `resolveAgencyScope` / `resolveWriteScope` (`src/features/Auth/agencyScope.ts`) acotan lecturas y escrituras a las agencias permitidas del usuario. Ya no dependen solo de la interfaz.

La **vista** es el frontend en React: consume la API vía `frontend/src/api.ts`, mantiene la sesión JWT en `localStorage` y presenta los datos en páginas por módulo (`frontend/src/pages/`).

## Requisitos

- Node.js 20+ y npm 10+
- Docker Desktop (recomendado) **o** PostgreSQL local

## Opción A (recomendada): levantar con Docker

La base de datos y la API se levantan con un solo comando.

```bash
# 1. Variables de entorno (obligatorio: JWT_SECRET)
cp .env.example .env
# edita .env y define JWT_SECRET (por ejemplo: openssl rand -hex 32)

# 2. Base de datos + API (migraciones y seeders corren solos)
docker compose up --build
```

La API queda en `http://localhost:3001` (configurable con `BACKEND_PORT`). El código de `backend/src` está montado en el contenedor, así que los cambios se recargan en caliente.

```bash
# 3. Frontend
cd frontend
npm install
echo 'VITE_PROXY_TARGET=http://localhost:3001' > .env.local
npm run dev
```

El panel queda en `http://localhost:5173`.

> Nota: el seed solo corre si la base de datos está vacía (no hay filas en
> `users`), así un reinicio no borra los datos creados. Usa `SEED_FORCE=1`
> para forzar el seed completo (restablece las cuentas de prueba y borra pagos).

## Opción B: PostgreSQL local sin Docker

1. Crea una base de datos vacía y configura `backend/.env`:

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:PUERTO/NOMBRE_DB"
JWT_SECRET="cambia-esto-por-un-secreto-seguro"
JWT_EXPIRES_IN="1d"
PORT=3000
BLOB_READ_WRITE_TOKEN="vercel_blob_rw_..."
```

`BLOB_READ_WRITE_TOKEN` es el token del almacén **privado** de Vercel Blob donde se guardan las fotos de los paquetes (ver `backend/.env.example`). Sin él, la subida de imágenes responde 503; el resto del sistema funciona.

2. Prepara Prisma y los datos, y arranca la API (desde `backend/`):

```bash
npm install
npx prisma generate
npx prisma migrate deploy
npm run db:seed
npm run dev
```

3. Arranca el frontend (desde `frontend/`): `npm install && npm run dev`. El proxy de Vite apunta por defecto a `http://localhost:3000`; si tu API corre en otro puerto, define `VITE_PROXY_TARGET` en `frontend/.env.local`.

## Credenciales de prueba

Con los seeders ejecutados puedes entrar al panel con:

```text
admin@drlogistics.local
Admin123*
```

## Módulos del panel

- **Dashboard**: métricas de la red (usuarios, agencias, envíos, montos), distribución de envíos por estado y órdenes recientes.
- **Usuarios**: CRUD de cuentas (Administrador, Distribuidor, Cliente).
- **Agencias**: CRUD de sucursales con responsable, ubicación y estado.
- **Envíos**: CRUD de órdenes con ruta origen→destino, cliente, monto y los nueve estados del ciclo de vida de una transferencia.
- **Paquetes**: registro de paquetes físicos con código de rastreo único generado por el servidor (DRL-AÑO-XXXXXXXX), destinatario (contacto), peso, estado físico (recibido → en tránsito → en almacén → en reparto → entregado / devuelto) y envío asignado.
- **Contactos**: ficha personal 1:1 por usuario (nombre, dirección, nacimiento) con etiquetas de segmentación.
- **Subcuentas de agencia**: selector de agencia activa en la barra superior (estilo GHL) que acota los datos del panel; cada agencia gestiona sus miembros con roles internos (Propietario, Gerente, Operador, Lector) y permisos descritos.
- **Conversaciones**: bandeja estilo WhatsApp sobre los contactos reales, con estados de entrega (enviado/entregado/leído) y sincronización simulada de alta fidelidad.
- **Automatizaciones**: editor visual de flujos (React Flow) organizados en carpetas, con lienzo vertical y catálogo de acciones buscable; disparadores (incluido "webhook recibido"), pasos de esperar, enviar WhatsApp, enviar email, agregar etiqueta, enviar webhook y lógica de ramificación (condición Sí/No y switch), organizados en carpetas, con resaltado de variables y disparo manual de prueba. Los flujos se guardan en la base de datos y pueden dispararse por webhook (`POST /hooks/automations/:id`); el motor de ejecución queda fuera del alcance de esta entrega.
- **Apariencia**: modo claro/oscuro global y un configurador de tema por subcuenta (color de acento y forma) que se aplica al activar la agencia.
- **Interacción**: barra lateral colapsable y tablas ordenables por columna en todos los módulos.

## API

Endpoints principales (todos los módulos de datos requieren un Bearer token con rol `ADMIN`):

| Método(s) | Ruta | Descripción |
|---|---|---|
| POST | `/auth/login` | Inicia sesión y devuelve el JWT |
| POST | `/auth/register` | Registro público (siempre crea cuentas `USER`) |
| GET/POST/PUT/DELETE | `/users` | CRUD de usuarios (solo ADMIN) |
| GET/POST/PUT/DELETE | `/agencies` | CRUD de agencias (solo ADMIN) |
| GET/POST/PUT/DELETE | `/orders` | CRUD de órdenes (solo ADMIN) |
| GET/POST/PUT/DELETE | `/packages` | CRUD de paquetes con tracking generado (solo ADMIN) |
| GET/POST/PUT/DELETE | `/info` | CRUD de información de contacto (solo ADMIN) |
| GET/POST/PUT/DELETE | `/memberships` | Miembros por agencia con rol interno (solo ADMIN) |
| GET/POST/PUT/DELETE | `/automations` | Flujos del editor de automatizaciones (solo ADMIN) |
| PUT | `/agencies/:id/theme` | Apariencia (acento/forma) de la subcuenta (solo ADMIN) |
| POST | `/hooks/automations/:id` | Disparo público de una automatización por webhook |
| POST | `/uploads/images` | Sube una foto de paquete (cuerpo binario, máx. 16 MB) al almacén privado de Vercel Blob (solo ADMIN) |
| GET | `/uploads/images/*` | Sirve la imagen desde el backend (el blob es privado; ruta pública para que `<img>` funcione) |
| GET | `/tracking` | Rastreo público por guía (`/tracking?envio_id=<guía>` en el frontend), sin datos personales |

Notas de seguridad:

- El registro público **no** acepta rol: las cuentas privilegiadas se crean desde el panel por un administrador autenticado.
- Las respuestas de usuarios nunca incluyen el hash de contraseña ni tokens de verificación o restablecimiento.
- El frontend guarda la sesión en `localStorage` bajo la clave `dr-logistics-admin-session` y la invalida automáticamente ante respuestas 401/403.

## Cambios realizados y evidencia de Git

El proyecto evolucionó en fases visibles en el historial de commits (`git log --oneline`):

1. **Base MVC** — features de Auth, Users, UsersInformation, Agencies y Orders con rutas, controladores, servicios y repositorios (`feat(auth)`, `feat(backend)`, `feat(database)`).
2. **Primer frontend** — panel administrativo en React con login y gestión de usuarios/agencias (`feat(frontend)`).
3. **Sistema de diseño** — contexto de producto y diseño documentados (`PRODUCT.md`, `DESIGN.md`) y refinamiento tipográfico/cromático (`style(frontend)`).
4. **Endurecimiento** — mensajes de error significativos en español en toda la API, cierre del registro público con rol arbitrario, protección de `/orders` e `/info` con `requireAdmin` (`fix(backend)`).
5. **Infraestructura** — dockerización del backend con PostgreSQL, migraciones y seeders automáticos (`feat: dockeriza`, `chore(docker)`).
6. **Panel completo** — reconstrucción de la interfaz con Tailwind + shadcn/ui: shell con navegación lateral, dashboard de métricas y CRUDs de los cuatro módulos de datos, verificados de extremo a extremo con un navegador real (`feat(frontend)`).
7. **Pruebas y endurecimiento de la API** — vitest + supertest (`bd6d89c`), manejador global de errores (`c36bd27`), permisos por agencia y administrador de red en el servidor (`6b9f0e2`, `ec5defa`), auditoría por subcuenta (`2f17b79`, `d9ded5c`), seed solo con base vacía (`98ffc70`), sin tokens ni hashes en respuestas (`e8291f4`, `6f67052`), estado de la orden y 404 (`c10c5b3`) y rastreo con códigos inválidos (`861c9ae`).
8. **Funcionalidades nuevas** — envío con sus paquetes en una transacción (`ed820fc`), fotos en Vercel Blob privado (`2a71fbf`, `1ebc1eb`), URL pública de rastreo `/tracking?envio_id=<guía>` (`b6e6e03`), diagrama de componentes (`98d1ea9`) y confirmación o rechazo de pagos (`5ad52e5`).

Documentación de apoyo: [Plan de Pruebas de Regresión](<Plan de Pruebas de Regresion - Dr-Logistics-CA.pdf>) y [guion de demostración](docs/guion-demo.md).

## Comandos frecuentes

```bash
# Stack completo con Docker
docker compose up --build      # levantar db + api
docker compose down            # detener
docker compose logs -f backend # logs de la API

# Backend (local)
cd backend && npm run dev
npm run db:seed
npx prisma studio
npm test                       # pruebas (vitest + supertest, src/__tests__)

# Frontend
cd frontend && npm run dev
npm run build
npm run lint
```
