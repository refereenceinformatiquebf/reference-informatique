-- Attestations de participation, reçus de paiement, assistant (mini-administrateur).
-- Migration ADDITIVE : le code déjà en production l'ignore sans dommage
-- (nouveau rôle jamais attribué avant le déploiement, colonnes nulles, nouvelle table).

-- 1. Nouveau rôle : l'assistant.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'ASSISTANT';

-- 2. Commandes : qui a créé la commande manuelle, et numéro du reçu de paiement.
ALTER TABLE "orders" ADD COLUMN "created_by_id" UUID;
ALTER TABLE "orders" ADD COLUMN "receipt_number" TEXT;

CREATE UNIQUE INDEX "orders_receipt_number_key" ON "orders"("receipt_number");
CREATE INDEX "orders_created_by_id_idx" ON "orders"("created_by_id");

ALTER TABLE "orders" ADD CONSTRAINT "orders_created_by_id_fkey"
  FOREIGN KEY ("created_by_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Numérotation des reçus : une séquence, donc atomique même si deux reçus sont
-- demandés au même instant (voir lib/receipts/number.ts).
CREATE SEQUENCE IF NOT EXISTS "receipt_number_seq" START WITH 1 INCREMENT BY 1;

-- 3. Attestations de participation.
CREATE TYPE "AttestationStatus" AS ENUM ('VALIDE', 'REVOQUE');

CREATE TABLE "attestations" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "profile_id" UUID,
    "product_id" UUID,
    "full_name" TEXT NOT NULL,
    "email" TEXT,
    "formation" TEXT NOT NULL,
    "duration" TEXT,
    "topics" TEXT[],
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "issued_on" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "AttestationStatus" NOT NULL DEFAULT 'VALIDE',
    "revoked_at" TIMESTAMP(3),
    "revoke_reason" TEXT,
    "sent_at" TIMESTAMP(3),
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attestations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "attestations_code_key" ON "attestations"("code");
CREATE INDEX "attestations_profile_id_idx" ON "attestations"("profile_id");
CREATE INDEX "attestations_email_idx" ON "attestations"("email");
CREATE INDEX "attestations_product_id_idx" ON "attestations"("product_id");
CREATE INDEX "attestations_status_created_at_idx" ON "attestations"("status", "created_at");

ALTER TABLE "attestations" ADD CONSTRAINT "attestations_profile_id_fkey"
  FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "attestations" ADD CONSTRAINT "attestations_product_id_fkey"
  FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Données personnelles : Row Level Security activée SANS politique, et plus aucun
-- droit pour l'API publique. Seule l'application (connexion serveur) y accède.
ALTER TABLE "attestations" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "attestations" FROM anon, authenticated;
REVOKE ALL ON SEQUENCE "receipt_number_seq" FROM anon, authenticated;
