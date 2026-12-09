-- Base « Clients WhatsApp » : clients guidés sur WhatsApp, enregistrés par l'assistant ou
-- l'administrateur. Migration ADDITIVE (deux tables nouvelles) : le code déjà en production
-- l'ignore sans dommage. Voir PROMPTS-CLIENTS-WHATSAPP.md.

CREATE TABLE "whatsapp_clients" (
    "id" UUID NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "service_name" TEXT NOT NULL,
    "amount_paid" INTEGER,
    "served_on" DATE NOT NULL,
    "notes" TEXT,
    "created_by_id" UUID,
    "created_by_label" TEXT,
    "email_sent_at" TIMESTAMP(3),
    "email_send_count" INTEGER NOT NULL DEFAULT 0,
    "receipt_number" TEXT,
    "receipt_issued_at" TIMESTAMP(3),
    "receipt_emailed_at" TIMESTAMP(3),
    "receipt_email_count" INTEGER NOT NULL DEFAULT 0,
    "archived_at" TIMESTAMP(3),
    "archive_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_clients_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "whatsapp_client_events" (
    "id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "detail" TEXT,
    "actor_label" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_client_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "whatsapp_clients_receipt_number_key" ON "whatsapp_clients"("receipt_number");
CREATE INDEX "whatsapp_clients_created_by_id_created_at_idx" ON "whatsapp_clients"("created_by_id", "created_at");
CREATE INDEX "whatsapp_clients_phone_idx" ON "whatsapp_clients"("phone");
CREATE INDEX "whatsapp_clients_email_idx" ON "whatsapp_clients"("email");
CREATE INDEX "whatsapp_clients_served_on_idx" ON "whatsapp_clients"("served_on");
CREATE INDEX "whatsapp_client_events_client_id_created_at_idx" ON "whatsapp_client_events"("client_id", "created_at");
CREATE INDEX "whatsapp_client_events_type_created_at_idx" ON "whatsapp_client_events"("type", "created_at");

ALTER TABLE "whatsapp_clients" ADD CONSTRAINT "whatsapp_clients_created_by_id_fkey"
  FOREIGN KEY ("created_by_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "whatsapp_client_events" ADD CONSTRAINT "whatsapp_client_events_client_id_fkey"
  FOREIGN KEY ("client_id") REFERENCES "whatsapp_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Données personnelles : Row Level Security activée SANS politique, et plus aucun droit pour
-- l'API publique. Seule l'application (connexion serveur) y accède.
ALTER TABLE "whatsapp_clients" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "whatsapp_client_events" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "whatsapp_clients" FROM anon, authenticated;
REVOKE ALL ON "whatsapp_client_events" FROM anon, authenticated;
