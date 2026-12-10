import type { Metadata } from "next";
import { AdminHeader } from "@/components/admin/ui";
import { requireAssistantView } from "@/lib/auth/dal";
import { dayOf } from "@/lib/availability/rules";
import { listAbsencesSafe } from "@/lib/availability/server";
import { AwayBanner } from "@/components/assistant/away-banner";
import { FollowUpNotices } from "@/components/assistant/follow-up-notices";
import { OrderCards } from "@/components/assistant/order-cards";
import { getVerifiedFollowUps } from "@/lib/assistant/verified-follow-ups";
import {
  FOLLOW_UP_MIN_AGE_HOURS,
  FOLLOW_UP_VISIBLE_FROM,
} from "@/lib/assistant/rules";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Commandes à relancer" };
export const dynamic = "force-dynamic";

export default async function AssistantFollowUpsPage() {
  // Le rôle est revérifié ici : un layout ne se rejoue pas à chaque navigation.
  const assistant = await requireAssistantView();
  // Avant d'afficher quoi que ce soit, chaque commande en ligne est vérifiée auprès de SasPay :
  // un client qui a payé n'est jamais relancé.
  const { rows, recovered, unverified } = await getVerifiedFollowUps();
  const fresh = rows.filter((row) => !row.lastChase).length;
  const absences = await listAbsencesSafe([assistant.id]);

  return (
    <>
      <AwayBanner absences={absences} today={dayOf(new Date())} />
      <AdminHeader
        title="Commandes à relancer"
        subtitle={`Paiements non terminés depuis au moins ${FOLLOW_UP_MIN_AGE_HOURS} heure, à partir du ${formatDate(FOLLOW_UP_VISIBLE_FROM)}.${
          rows.length > 0
            ? ` ${rows.length} à traiter, dont ${fresh} jamais relancée${fresh > 1 ? "s" : ""}.`
            : ""
        }`}
      />
      <FollowUpNotices recovered={recovered} unverified={unverified} />
      <OrderCards
        rows={rows}
        chaseActions
        assistantId={assistant.id}
        empty={{
          title: "Rien à relancer pour l'instant",
          description:
            "Les commandes dont le paiement n'est pas terminé apparaissent ici au bout d'une heure, après vérification du paiement.",
        }}
      />
    </>
  );
}
