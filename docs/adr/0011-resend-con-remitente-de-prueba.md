# Correo con Resend y remitente de prueba, sin dominio propio

Fecha: 2026-11-29 · Estado: aceptada

## Contexto
La plataforma envía verificación de cuenta, restablecimiento de contraseña, enlace mágico y mensajes de automatizaciones. El proyecto no tiene un dominio verificado.

## Decisión
`backend/src/shared/mailer.ts` usa la API de Resend. Sin `RESEND_FROM`, el remitente es `Dr Logistics <onboarding@resend.dev>`; sin `RESEND_API_KEY`, el envío se simula y se registra en consola. Resend limita ese remitente de prueba al correo del dueño de la cuenta (restricción de Resend, no verificable en este repo). Las plantillas por agencia y los dominios de envío (`email_domains`) son configuración de interfaz y no verifican un dominio real.

## Consecuencias
- En la demo solo el correo del dueño de la cuenta de Resend recibe mensajes; a los demás Resend responde con rechazo (se muestra su código y mensaje).
- En modo simulado los endpoints públicos pueden devolver tokens de verificación; con clave real no.
- Enviar a clientes reales exige verificar un dominio y definir `RESEND_FROM`.

Referencia: `backend/src/shared/mailer.ts`, commit `405a284`.
