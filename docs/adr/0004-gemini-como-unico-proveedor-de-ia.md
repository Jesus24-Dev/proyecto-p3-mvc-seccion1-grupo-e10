# Gemini como único proveedor de IA, con clave solo en el servidor

Fecha: 2026-11-29 · Estado: aceptada

## Contexto
El paso "Generar con IA" admitía OpenAI y Anthropic, y cada automatización guardaba su propia clave de API. Eso dispersaba secretos y complicaba el código.

## Decisión
`backend/src/shared/ai.ts` llama a la API REST de Gemini sin SDK, con la clave `GEMINI_API_KEY` leída solo del entorno del servidor y enviada en la cabecera `x-goog-api-key`. El modelo es `gemini-3.1-flash-lite` y se cambia con `GEMINI_MODEL`. Se retiran OpenAI, Anthropic y las claves por flujo; los ajustes antiguos del flujo se ignoran.

## Consecuencias
- Sin `GEMINI_API_KEY`, `/ai/*` responde 503 y el paso de IA falla con aviso.
- Cambiar de proveedor toca solo `shared/ai.ts`.
- Hay timeout de 20 s; un fallo del proveedor da 502.
- La clave nunca llega al navegador ni a la base de datos.

Referencia: commit `ee46536`, `backend/src/features/AI/ai.service.ts`.
