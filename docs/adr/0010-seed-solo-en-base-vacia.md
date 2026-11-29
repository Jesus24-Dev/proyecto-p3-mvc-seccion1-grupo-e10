# El seed solo corre en una base vacía y los datos demo son relativos a hoy

Fecha: 2026-11-29 · Estado: aceptada

## Contexto
El contenedor ejecuta el seed al arrancar. Un reinicio borraba o duplicaba los datos creados a mano (commit `98ffc70`). Además, datos con fechas fijas envejecen: el panel de reportes quedaba vacío.

## Decisión
`shouldSeed` solo siembra si no hay usuarios, o si `SEED_FORCE=1` (o `true`). El generador determinista de `database/seeders/demo-data.ts` crea seis meses de actividad (81 envíos, 136 paquetes, 91 pagos, 36 contactos) con fechas calculadas respecto al día actual, y cumple las reglas de negocio (envíos completados pagados y entregados, COLLECT pagado).

## Consecuencias
- `SEED_FORCE=1` restablece las cuentas de prueba: úsalo solo en una base vacía o desechable.
- Cada ejecución del seed produce fechas distintas, pero con la misma forma.
- Cambiar una regla de negocio exige actualizar el generador para que los datos sigan válidos.

Referencia: `backend/src/database/seeders/seed-guard.ts`, `docs/guion-demo.md`.
