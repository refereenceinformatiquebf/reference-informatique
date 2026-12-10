-- Licences et codes distribués par l'assistant, taux de commission et versements.
-- Migration ADDITIVE (types et tables nouvelles) : le code déjà en production l'ignore sans dommage.
-- Voir PROMPTS-ASSISTANT-PRO.md (décisions D14 à D23).

CREATE TYPE "StockKind" AS ENUM ('CODE_4', 'LICENCE_EN_LIGNE', 'LICENCE_HORS_LIGNE');
CREATE TYPE "StockStatus" AS ENUM ('DISPONIBLE', 'ENVOYE', 'RETIRE');

CREATE TABLE "assistant_stock_items" (
    "id" UUID NOT NULL,
    "kind" "StockKind" NOT NULL,
    "value" TEXT NOT NULL,
    "lot" TEXT,
    "status" "StockStatus" NOT NULL DEFAULT 'DISPONIBLE',
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMP(3),
    "sent_by_id" UUID,
    "sent_by_label" TEXT,
    "client_name" TEXT,
    "client_phone" TEXT,
    "whatsapp_client_id" UUID,
    "note" TEXT,
    "withdrawn_at" TIMESTAMP(3),
    "withdraw_reason" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assistant_stock_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "assistant_commission_rates" (
    "id" UUID NOT NULL,
    "assistant_id" UUID NOT NULL,
    "rate_bp" INTEGER NOT NULL,
    "effective_from" DATE NOT NULL,
    "created_by_label" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assistant_commission_rates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "assistant_commission_payouts" (
    "id" UUID NOT NULL,
    "assistant_id" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "paid_on" DATE NOT NULL,
    "method" TEXT,
    "note" TEXT,
    "created_by_label" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voided_at" TIMESTAMP(3),
    "void_reason" TEXT,
    "voided_by_label" TEXT,

    CONSTRAINT "assistant_commission_payouts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "assistant_stock_items_kind_value_key" ON "assistant_stock_items"("kind", "value");
CREATE INDEX "assistant_stock_items_kind_status_received_at_idx" ON "assistant_stock_items"("kind", "status", "received_at");
CREATE INDEX "assistant_stock_items_sent_by_id_sent_at_idx" ON "assistant_stock_items"("sent_by_id", "sent_at");
CREATE INDEX "assistant_stock_items_whatsapp_client_id_idx" ON "assistant_stock_items"("whatsapp_client_id");
CREATE UNIQUE INDEX "assistant_commission_rates_assistant_id_effective_from_key" ON "assistant_commission_rates"("assistant_id", "effective_from");
CREATE INDEX "assistant_commission_payouts_assistant_id_paid_on_idx" ON "assistant_commission_payouts"("assistant_id", "paid_on");

ALTER TABLE "assistant_stock_items" ADD CONSTRAINT "assistant_stock_items_sent_by_id_fkey"
  FOREIGN KEY ("sent_by_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "assistant_stock_items" ADD CONSTRAINT "assistant_stock_items_whatsapp_client_id_fkey"
  FOREIGN KEY ("whatsapp_client_id") REFERENCES "whatsapp_clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "assistant_commission_rates" ADD CONSTRAINT "assistant_commission_rates_assistant_id_fkey"
  FOREIGN KEY ("assistant_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assistant_commission_payouts" ADD CONSTRAINT "assistant_commission_payouts_assistant_id_fkey"
  FOREIGN KEY ("assistant_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Un taux est une proportion du chiffre d'affaires (0 à 100 %) ; un versement est strictement positif.
ALTER TABLE "assistant_commission_rates" ADD CONSTRAINT "assistant_commission_rates_rate_bp_check" CHECK ("rate_bp" BETWEEN 0 AND 10000);
ALTER TABLE "assistant_commission_payouts" ADD CONSTRAINT "assistant_commission_payouts_amount_check" CHECK ("amount" > 0);

-- Données sensibles (licences) et financières : Row Level Security activée SANS politique, et plus aucun
-- droit pour l'API publique. Seule l'application (connexion serveur) y accède.
ALTER TABLE "assistant_stock_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "assistant_commission_rates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "assistant_commission_payouts" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "assistant_stock_items" FROM anon, authenticated;
REVOKE ALL ON "assistant_commission_rates" FROM anon, authenticated;
REVOKE ALL ON "assistant_commission_payouts" FROM anon, authenticated;
