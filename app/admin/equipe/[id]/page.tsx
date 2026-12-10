import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AssistantDashboardView } from "@/components/assistant/dashboard-view";
import { AssistantTabs } from "@/components/admin/assistant-tabs";
import { requireAdmin } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma/client";
import { parsePeriod } from "@/lib/assistant/dashboard";
import { loadAssistantDashboard } from "@/lib/assistant/dashboard-queries";

export const metadata: Metadata = { title: "Tableau de bord d'un assistant" };
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Le tableau de bord d'un assistant, vu par le propriétaire : exactement les mêmes chiffres que
 * ceux que l'assistant voit chez lui, en lecture seule (aucun bouton d'action).
 */
export default async function AdminAssistantDashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const assistant = await prisma.profile.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, role: true },
  });
  // Seul un assistant a un tableau de bord : un client ou un administrateur n'en a pas.
  if (!assistant || assistant.role !== "ASSISTANT") notFound();

  const period = parsePeriod((await searchParams).periode);
  const now = new Date();
  const data = await loadAssistantDashboard(assistant, period.days, now);

  return (
    <AssistantDashboardView
      data={data}
      period={period}
      basePath={`/admin/equipe/${assistant.id}`}
      mode="owner"
      title={assistant.name}
      subtitle={assistant.email ?? "Assistant"}
      back={{ href: "/admin/equipe", label: "Équipe" }}
      tabs={
        <AssistantTabs
          assistantId={assistant.id}
          name={assistant.name}
          active="tableau"
        />
      }
      links={{
        clientBase: "/admin/clients-whatsapp",
        clientList: `/admin/clients-whatsapp?assistant=${assistant.id}`,
      }}
      now={now}
    />
  );
}
