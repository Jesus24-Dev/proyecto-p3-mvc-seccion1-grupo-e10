-- Token del enlace público de seguimiento de un envío (/envio/<token>).
-- null = el envío no está compartido.
ALTER TABLE "orders" ADD COLUMN "share_token" TEXT;

CREATE UNIQUE INDEX "orders_share_token_key" ON "orders"("share_token");
