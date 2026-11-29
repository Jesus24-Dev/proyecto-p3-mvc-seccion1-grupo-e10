-- Atribuye cada acción de la bitácora a una subcuenta (agencia) para poder
-- filtrar la auditoría por subcuenta. null = acción de red/global.
ALTER TABLE "audit_logs" ADD COLUMN "agency_id" TEXT;

CREATE INDEX "audit_logs_agency_id_idx" ON "audit_logs"("agency_id");
