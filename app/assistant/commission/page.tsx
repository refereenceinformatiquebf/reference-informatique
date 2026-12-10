import type { Metadata } from "next";
import { CommissionUnavailable } from "@/components/assistant/commission-unavailable";
import { CommissionView } from "@/components/assistant/commission-view";
import { requireAssistantView } from "@/lib/auth/dal";
import { parseMonth, percentLabel } from "@/lib/assistant/commission";
import { loadCommission } from "@/lib/assistant/commission-server";

export const metadata: Metadata = { title: "Ma commission" };
export const dynamic = "force-dynamic";

/**
 * Sa commission, rien que la sienne : taux, gagné, versé, reste à verser, détail ligne par ligne.
 * Lecture filtrée par son identifiant (voir lib/assistant/commission-server.ts).
 */
export default async function AssistantCommissionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const assistant = await requireAssistantView();
  const params = await searchParams;
  const now = new Date();
  const raw = Array.isArray(params.mois) ? params.mois[0] : params.mois;
  const month = parseMonth(raw, now);
  let data: Awaited<ReturnType<typeof loadCommission>> | null = null;
  try {
    data = await loadCommission(assistant.id, now);
  } catch (error) {
    console.error(
      "[commission] lecture impossible :",
      error instanceof Error ? error.message : error,
    );
  }
  if (!data) return <CommissionUnavailable title="Ma commission" />;

  return (
    <CommissionView
      data={data}
      month={month}
      basePath="/assistant/commission"
      pdfHref={`/api/commission/releve?mois=${month}&assistant=${assistant.id}`}
      mode="assistant"
      title="Ma commission"
      subtitle={
        data.currentRateBp > 0
          ? `Vous touchez ${percentLabel(data.currentRateBp)} de tout ce que vous encaissez.`
          : "Votre taux de commission n'est pas encore défini."
      }
    />
  );
}
