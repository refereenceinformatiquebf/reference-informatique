import type { Metadata } from "next";
import { AwayBanner } from "@/components/assistant/away-banner";
import { AssistantDashboardView } from "@/components/assistant/dashboard-view";
import { requireAssistantView } from "@/lib/auth/dal";
import { dayOf } from "@/lib/availability/rules";
import { listAbsencesSafe } from "@/lib/availability/server";
import { parsePeriod } from "@/lib/assistant/dashboard";
import { loadAssistantDashboard } from "@/lib/assistant/dashboard-queries";

export const metadata: Metadata = { title: "Tableau de bord" };
export const dynamic = "force-dynamic";

/**
 * Accueil de l'assistant : SON chiffre d'affaires (commandes manuelles payées et clients WhatsApp),
 * sa progression et ses relances. Rien d'autre : jamais les ventes de la boutique ni celles d'un
 * autre assistant (voir lib/assistant/dashboard-queries.ts).
 */
export default async function AssistantDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Le rôle est revérifié ici : un layout ne se rejoue pas à chaque navigation.
  const assistant = await requireAssistantView();
  const period = parsePeriod((await searchParams).periode);
  const now = new Date();
  const [data, absences] = await Promise.all([
    loadAssistantDashboard(assistant, period.days, now),
    listAbsencesSafe([assistant.id]),
  ]);
  const firstName = assistant.name.split(" ")[0] || assistant.name;

  return (
    <>
      <AwayBanner absences={absences} today={dayOf(now)} />
      <AssistantDashboardView
        data={data}
        period={period}
        basePath="/assistant"
        mode="assistant"
        title={`Bonjour ${firstName}`}
        subtitle="Votre tableau de bord"
        links={{
          followUps: "/assistant/relances",
          newClient: "/assistant/clients/nouveau",
          newOrder: "/assistant/commandes/nouvelle",
          clientBase: "/assistant/clients",
          clientList: "/assistant/clients",
          orderList: "/assistant/commandes",
          commission: "/assistant/commission",
        }}
        now={now}
      />
    </>
  );
}
