import type { Metadata } from "next";
import { AdminHeader } from "@/components/admin/ui";
import { requireAssistantView } from "@/lib/auth/dal";
import { OrderCards } from "@/components/assistant/order-cards";
import { getFollowUps } from "@/lib/assistant/queries";
import {
  FOLLOW_UP_MAX_AGE_DAYS,
  FOLLOW_UP_MIN_AGE_HOURS,
} from "@/lib/assistant/rules";

export const metadata: Metadata = { title: "Commandes à relancer" };
export const dynamic = "force-dynamic";

export default async function AssistantFollowUpsPage() {
  // Le rôle est revérifié ici : un layout ne se rejoue pas à chaque navigation.
  await requireAssistantView();
  const rows = await getFollowUps();
  const fresh = rows.filter((row) => !row.lastChase).length;

  return (
    <>
      <AdminHeader
        title="Commandes à relancer"
        subtitle={`Paiements non terminés depuis au moins ${FOLLOW_UP_MIN_AGE_HOURS} heure, sur les ${FOLLOW_UP_MAX_AGE_DAYS} derniers jours.${
          rows.length > 0
            ? ` ${rows.length} à traiter, dont ${fresh} jamais relancée${fresh > 1 ? "s" : ""}.`
            : ""
        }`}
      />
      <OrderCards
        rows={rows}
        chaseActions
        empty={{
          title: "Rien à relancer pour l'instant",
          description:
            "Les commandes dont le paiement n'est pas terminé apparaissent ici au bout d'une heure.",
        }}
      />
    </>
  );
}
