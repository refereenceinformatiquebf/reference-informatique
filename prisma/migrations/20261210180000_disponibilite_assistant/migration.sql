-- Disponibilité des assistants : les périodes d'absence qu'ils déclarent. Pendant une absence, le
-- rapport des commandes à relancer part vers le propriétaire (voir lib/availability/).
-- Migration ADDITIVE (une table nouvelle) : le code déjà en production l'ignore sans dommage.

CREATE TABLE "assistant_absences" (
    "id" UUID NOT NULL,
    "assistant_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "reason" TEXT,
    "by_owner" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelled_at" TIMESTAMP(3),
    "start_notified_at" TIMESTAMP(3),
    "end_notified_at" TIMESTAMP(3),

    CONSTRAINT "assistant_absences_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "assistant_absences_assistant_id_start_date_idx" ON "assistant_absences"("assistant_id", "start_date");
CREATE INDEX "assistant_absences_end_date_idx" ON "assistant_absences"("end_date");

ALTER TABLE "assistant_absences" ADD CONSTRAINT "assistant_absences_assistant_id_fkey"
  FOREIGN KEY ("assistant_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Le dernier jour ne précède jamais le premier.
ALTER TABLE "assistant_absences" ADD CONSTRAINT "assistant_absences_period_check" CHECK ("end_date" >= "start_date");

-- Row Level Security activée SANS politique : seule l'application (connexion serveur) y accède.
ALTER TABLE "assistant_absences" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "assistant_absences" FROM anon, authenticated;
