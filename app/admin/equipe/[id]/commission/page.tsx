import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminAction } from "@/components/admin/admin-action";
import { AssistantTabs } from "@/components/admin/assistant-tabs";
import { PayoutForm, RateForm } from "@/components/admin/commission-forms";
import { CommissionUnavailable } from "@/components/assistant/commission-unavailable";
import { CommissionView } from "@/components/assistant/commission-view";
import { requireAdmin } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma/client";
import { parseMonth, percentLabel } from "@/lib/assistant/commission";
import { loadCommission } from "@/lib/assistant/commission-server";
import {
  recordPayoutAction,
  setRateAction,
  voidPayoutAction,
} from "@/lib/actions/admin/commission";
import { formatPrice } from "@/lib/format";

export const metadata: Metadata = { title: "Commission d'un assistant" };
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * La commission d'un assistant, vue et gérée par le propriétaire : mêmes chiffres que chez
 * l'assistant, plus le taux, les versements et l'annulation d'un versement.
 */
export default async function AdminAssistantCommissionPage({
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
  if (!assistant || assistant.role !== "ASSISTANT") notFound();

  const now = new Date();
  const raw = (await searchParams).mois;
  const month = parseMonth(Array.isArray(raw) ? raw[0] : raw, now);
  let data: Awaited<ReturnType<typeof loadCommission>> | null = null;
  try {
    data = await loadCommission(assistant.id, now);
  } catch (error) {
    console.error(
      "[commission] lecture impossible :",
      error instanceof Error ? error.message : error,
    );
  }
  if (!data) {
    return (
      <CommissionUnavailable
        title={assistant.name}
        back={{ href: "/admin/equipe", label: "Équipe" }}
      />
    );
  }
  const today = now.toISOString().slice(0, 10);
  const balance = data.statement.totals.balance;

  return (
    <CommissionView
      data={data}
      month={month}
      basePath={`/admin/equipe/${assistant.id}/commission`}
      pdfHref={`/api/commission/releve?mois=${month}&assistant=${assistant.id}`}
      mode="owner"
      title={assistant.name}
      subtitle={assistant.email ?? "Assistant"}
      back={{ href: "/admin/equipe", label: "Équipe" }}
      tabs={
        <AssistantTabs
          assistantId={assistant.id}
          name={assistant.name}
          active="commission"
        />
      }
      payoutActions={(payoutId) => (
        <AdminAction
          action={voidPayoutAction}
          hidden={{ payoutId }}
          label="Annuler"
          variant="ghost"
          size="sm"
          confirm={{
            title: "Annuler ce versement ?",
            description:
              "Il sort du total versé mais reste visible avec son motif : rien n'est supprimé.",
            confirmLabel: "Annuler le versement",
            reasonLabel: "Motif (journalisé)",
            reasonRequired: true,
          }}
        />
      )}
    >
      <RateForm
        action={setRateAction}
        assistantId={assistant.id}
        currentPercent={
          data.currentRateBp > 0
            ? String(data.currentRateBp / 100).replace(".", ",")
            : "40"
        }
        today={today}
        history={data.steps.map((step) => ({
          from: step.effectiveFrom,
          label: percentLabel(step.rateBp),
        }))}
      />
      <PayoutForm
        action={recordPayoutAction}
        assistantId={assistant.id}
        today={today}
        balanceLabel={
          balance < 0
            ? `avance de ${formatPrice(-balance)}`
            : formatPrice(balance)
        }
      />
    </CommissionView>
  );
}
