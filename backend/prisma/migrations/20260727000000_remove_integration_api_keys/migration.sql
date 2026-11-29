-- Se retiran integraciones externas que no se implementarán.

-- Elimina las claves de API simuladas de la configuración del sistema.
ALTER TABLE "system_config" DROP COLUMN "bank_api_key";
ALTER TABLE "system_config" DROP COLUMN "ml_api_key";

-- Neutraliza el nombre de banco por defecto a un valor genérico.
ALTER TABLE "transactions" ALTER COLUMN "bank" SET DEFAULT 'Banco';
