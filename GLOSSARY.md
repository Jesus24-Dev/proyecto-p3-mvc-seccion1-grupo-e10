# Dr-Logistics-CA

CRM y panel de operaciones de una red courier venezolana ficticia. Una red agrupa agencias; el personal registra clientes, envíos, paquetes y pagos. Los términos están en español porque la interfaz y el equipo lo usan. "Código:" indica el nombre en el código.

## Red y acceso

**Red**:
El conjunto de todas las agencias de Dr-Logistics-CA. Es el nivel más alto de visibilidad.
Código: sin modelo propio; es "todas las agencias" (`AgencyScope.all = true`).

**Agencia (sede)**:
Sucursal física con responsable y ubicación; origen o destino de envíos. Una agencia inactiva no puede ser origen ni destino.
Código: `agencies` (`is_active`, `latitude`, `longitude`).
_Avoid_: Sucursal, oficina

**Subcuenta**:
Una agencia vista como espacio de trabajo aislado (datos, etiquetas, plantillas, automatizaciones y apariencia propios). Se elige con el selector de la barra superior.
Código: `agencies` + cabecera `X-Active-Agency`.
_Avoid_: Cuenta (ya significa Usuario), cliente

**Vista agregada ("Todas las agencias")**:
Vista sin subcuenta activa: muestra todo lo que el usuario puede ver. Los recursos de red solo aparecen aquí.
Código: `AgencyContext` con agencia `null`; sin `X-Active-Agency`.

**Administrador de red**:
Personal con acceso a todas las agencias. Un SUPERADMIN, además, puede enviar contactos a la papelera, borrarlos definitivamente y borrar checkpoints.
Código: `roles.ADMIN`, `roles.SUPERADMIN`.
_Avoid_: Admin global

**Rol de subcuenta**:
Personal limitado a las agencias donde tiene membresía. Su rol concreto es el Operador de sede.
Código: `roles.DISTRIBUTOR`.
_Avoid_: Rol de red (usar solo para ADMIN y SUPERADMIN)

**Operador de sede (DISTRIBUTOR)**:
Rol de subcuenta que administra una sede. Decisión: en la UI se muestra "Operador de sede"; el valor del código sigue siendo `DISTRIBUTOR`.
Código: `roles.DISTRIBUTOR`, `roleLabel`.
_Avoid_: Distribuidor (en la UI y en la documentación), repartidor (no existe como rol)

**Membresía**:
Vínculo de un usuario con una agencia y su rol interno (propietario, gerente, operador o lector). Define el alcance de un rol de subcuenta.
Código: `agency_members`, enum `agency_role` (OWNER, MANAGER, OPERATOR, VIEWER).
_Avoid_: Miembro, asignación

**Alcance (lectura / escritura)**:
Conjunto de agencias sobre las que una petición puede actuar. El de lectura respeta la subcuenta activa e ignora agencias inactivas; el de escritura cubre todas las agencias del usuario.
Código: `resolveAgencyScope`, `resolveWriteScope`, `scopeAllowsAgency`.
_Avoid_: Permisos, visibilidad

## Personas

**Contacto**:
Persona atendida por la red: la ficha CRM con datos, etiquetas, notas y paquetes. Pertenece a una agencia.
Código: `users_information`.
_Avoid_: Cliente (cuando se habla de la ficha), usuario

**Usuario (cuenta)**:
Credencial de acceso con correo y rol. Todo contacto tiene una; solo el personal inicia sesión. Un contacto suelto recibe una cuenta de respaldo oculta (rol USER, contraseña aleatoria, correo `contacto_<n>@drlogistics.local`).
Código: `users`, `createStandalone`.
_Avoid_: Cuenta de contacto

**Cliente**:
El contacto dueño de los paquetes de un envío; es quien paga y recibe. Es el que muestra la columna "Cliente".
Código: `packages.contact_id` (vía `users_information`).
_Avoid_: Usar "Cliente" para quien registró el envío

**Registrado por**:
El usuario de personal que registró el envío; no es el cliente.
Código: `orders.user_id` (`users`).
_Avoid_: Cliente, propietario

**Papelera**:
Borrado reversible de un contacto. Oculta también sus paquetes y pagos; solo un SUPERADMIN la usa.
Código: `deleted_at` en `users_information`, `packages`, `transactions`.
_Avoid_: Eliminar, archivar

## Envíos y paquetes

**Envío**:
Traslado de uno o más paquetes de una agencia de origen a una de destino, con monto, fechas y estado. Se crea junto con sus paquetes.
Código: `orders`, enum `transfer_status`.
_Avoid_: Orden, pedido, transferencia

**Estado del envío**:
Fase del envío, con etiqueta de mensajería: CREATED Registrado, PENDING_PAYMENT Pago pendiente, IN_REVIEW En revisión (en desuso), PROCESSING En ruta, READY_FOR_PICKUP Disponible para retiro, COMPLETED Completado, CANCELLED Cancelado, FAILED Fallido, REFUNDED Reembolsado. CANCELLED y REFUNDED son finales.
Decisión: el envío COMPLETED se muestra como "Completado". El paquete DELIVERED sigue como "Entregado" (ver Completado vs Entregado abajo).
Código: `transfer_status`, `ALLOWED_TRANSITIONS`, `orderStatusLabel`.
_Avoid_: Mezclarlo con el estado del paquete; "Entregado" para un envío (usar "Completado")

**Completado (envío) vs Entregado (paquete)**:
Decisión: "Completado" es el estado final de un envío (COMPLETED). "Entregado" es el estado de un paquete (DELIVERED). Son estados de entidades distintas y no se usan entre sí.
Código: `orderStatusLabel` (COMPLETED); `packageStatusLabel` (DELIVERED).
_Avoid_: "Entregado" en un envío; "Completado" en un paquete

**Paquete**:
Bulto físico con peso, dimensiones, fotos y guía propia; pertenece a un contacto y, opcionalmente, a un envío.
Código: `packages`, enum `package_status` (RECEIVED Recibido, IN_TRANSIT En tránsito, IN_WAREHOUSE En almacén, OUT_FOR_DELIVERY En reparto, DELIVERED Entregado, RETURNED Devuelto).
_Avoid_: Encomienda, bulto

**Guía (código de rastreo)**:
Identificador único del paquete con formato `DRL-YYYY-XXXXXXXX`, generado por el servidor.
Código: `packages.tracking_code`, `generateTrackingCode`.
_Avoid_: Tracking, número de seguimiento

**Checkpoint (movimiento del recorrido)**:
Registro de un estado del paquete en un momento y, si aplica, una agencia. El historial solo se anexa; un error se enmienda con una corrección: otro checkpoint con nota "Corrección: …".
Código: `package_events`, `POST /packages/:id/events`.
_Avoid_: Evento (choca con automatización), hito; editar o borrar un movimiento

**Etapa del pipeline**:
Columna del tablero de paquetes. Las seis etapas del sistema respaldan un estado de paquete y no se eliminan; las personalizadas no tienen estado. Son globales a la red.
Código: `pipeline_stages` (`is_system`, `status`), `packages.stage_id`.
_Avoid_: Estado (el estado es el valor canónico; la etapa es la columna)

**Enlace compartido**:
URL pública `/envio/<token>` de un envío, que el personal crea y puede revocar. Un token revocado o desconocido da 404.
Código: `orders.share_token`, `GET /tracking/orders/:token`.
_Avoid_: Link público, URL de seguimiento

**Rastreo público**:
Consulta sin sesión por guía en `/tracking/:code`. Muestra recorrido y estado; nunca datos personales ni montos.
Código: `TrackingRoutes`, `PublicTrackingResponse`.
_Avoid_: Rastreo del admin (el rastreo con sesión muestra al contacto)

## Pagos

**Pago**:
Monto que un contacto reporta contra un envío o paquete, con referencia, banco, método y estado. Nace PENDING; solo un pago PENDING pasa a APPROVED o REJECTED. Decisión: en la UI se llama "Pago" (plural "Pagos"; menú y página).
Código: tabla `transactions`, API `payments`, enum `payment_status`.
_Avoid_: Transacción en la UI, cobro, abono. Un pago "Pendiente" no es el "Pago pendiente" de un envío.

**PREPAID**:
Pago realizado en origen por quien envía.
Código: `payment_kind.PREPAID`.

**Método de pago**:
Medio de recepción: transferencia, pago móvil o efectivo; el efectivo no se valida contra el banco.
Código: `payment_method` (TRANSFER, MOBILE_PAYMENT, CASH).

**COLLECT (cobro a destino)**:
Pago que hace el destinatario al recibir. Un paquete con COLLECT no se entrega sin pago aprobado o en efectivo.
Código: `payment_kind.COLLECT`; UI "Cobro destino".
_Avoid_: Contra entrega, flete por cobrar

**Saldo pendiente**:
Monto del envío menos la suma de pagos aprobados; nunca negativo. Un pago nuevo no puede superarlo.
Código: `GET /payments/balance`, `getOrderBalance`.
_Avoid_: Deuda, por cobrar

**Tasa Bs**:
Bolívares por 1 USD, configurada a mano. 0 significa sin configurar. Los montos se guardan en USD; los Bs son un dato derivado.
Código: `system_config.bs_rate`.
_Avoid_: Dólar, cambio

**Monto en envíos**:
Suma de los montos de los envíos, sin contar cancelados, fallidos ni reembolsados. Es la cifra de facturación, no de caja.
Código: KPI del panel sobre `orders.amount`.
_Avoid_: Ingresos, ventas

**Cobrado**:
Suma de los pagos aprobados. Es la cifra de caja.
Código: KPI del panel sobre `transactions` con `status = APPROVED`.
_Avoid_: Ingresos, pagado

## Automatización y mensajería

**Automatización**:
Flujo de pasos creado en el editor visual, único por subcuenta. Solo corre si está activo.
Código: `automations` (`definition`, `is_active`).
_Avoid_: Workflow, flujo (en conversación; "flujo" es el lienzo)

**Disparador**:
Evento que inscribe un contacto: contacto creado, etiqueta agregada, paquete entregado, envío completado, cambio de etapa, webhook recibido o manual.
Código: nodo `trigger`; `domainEvents.ts`.
_Avoid_: Evento, trigger

**Paso**:
Nodo del flujo que hace una acción o decide una rama: esperar, enviar correo, etiquetar, webhook, generar con IA, condición, etc.
Código: `StepKind`, `FlowNode`.
_Avoid_: Acción (en el editor aparece como "acción del nodo"), nodo

**Inscripción**:
Recorrido de un contacto por un flujo, con estado y registro de cada paso.
Código: `automation_runs`, `automation_run_events`.
_Avoid_: Ejecución, run

**Plantilla de correo**:
Asunto y cuerpo HTML con variables `{{token}}`, propios de una subcuenta; se envían con el diseño común del correo.
Código: `email_templates`, `emailLayout.ts`.
_Avoid_: Template, mensaje

## Control

**Bitácora de auditoría**:
Registro de cada acción del personal sobre una entidad de negocio, atribuida a una subcuenta; sin subcuenta es acción de red.
Código: `audit_logs`, `recordAudit`.
_Avoid_: Log, historial (el historial es el del paquete o del contacto)

## Ambigüedades abiertas

- **Cliente**: la columna "Cliente" del envío sale del paquete; "Registrado por" sale de `orders.user_id`. Un envío con paquetes de dos contactos no tiene un único cliente.
- **Rastreo**: existen `/track` y `/tracking` apuntando a la misma página pública; falta elegir una ruta canónica.
