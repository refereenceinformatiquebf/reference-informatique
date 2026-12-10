import type { Metadata } from "next";
import { AdminHeader, EmptyState, Panel } from "@/components/admin/ui";
import { IconCle } from "@/components/icons";
import { StockCountsTiles } from "@/components/stock/stock-counts";
import { StockDrawForm } from "@/components/stock/stock-draw-form";
import { StockHistory } from "@/components/stock/stock-history";
import { drawStockAction } from "@/lib/actions/assistant/stock";
import { requireAssistantView } from "@/lib/auth/dal";
import { isStockKind } from "@/lib/stock/rules";
import { getStockCounts, listItems, type StockActor } from "@/lib/stock/server";
import { listClients } from "@/lib/whatsapp-clients/server";

export const metadata: Metadata = { title: "Licences et codes" };
export const dynamic = "force-dynamic";

/**
 * Distribuer une licence ou un code à 4 chiffres à un client : la valeur est prise dans le stock
 * (jamais deux fois la même) et le message WhatsApp est prêt. L'historique ne montre que SES envois.
 */
export default async function AssistantLicencesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const assistant = await requireAssistantView();
  const params = await searchParams;
  const one = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value;
  const typeParam = one(params.type);
  const initialKind =
    typeParam && isStockKind(typeParam) ? typeParam : undefined;
  const initialFiche = one(params.fiche);

  const actor: StockActor = {
    id: assistant.id,
    email: assistant.email,
    name: assistant.name,
    role: "ASSISTANT",
  };
  let loaded: Awaited<ReturnType<typeof load>> | null = null;
  try {
    loaded = await load(actor);
  } catch (error) {
    console.error(
      "[stock] lecture impossible :",
      error instanceof Error ? error.message : error,
    );
  }

  return (
    <>
      <AdminHeader
        title="Licences et codes"
        subtitle="Prenez un code d'activation ou une licence dans le stock et envoyez-le à votre client sur WhatsApp."
      />
      {!loaded ? (
        <div className="border-line bg-paper rounded-2xl border">
          <EmptyState
            icon={<IconCle />}
            title="Le stock n'est pas encore disponible"
            description="Il sera prêt dès que le propriétaire l'aura installé. Réessayez dans un instant."
          />
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <StockCountsTiles counts={loaded.counts} />
          <Panel
            title="Distribuer"
            subtitle="La valeur est attribuée au client et ne sera plus proposée à personne d'autre."
          >
            <StockDrawForm
              action={drawStockAction}
              available={{
                CODE_4: loaded.counts.CODE_4.available,
                LICENCE_EN_LIGNE: loaded.counts.LICENCE_EN_LIGNE.available,
                LICENCE_HORS_LIGNE: loaded.counts.LICENCE_HORS_LIGNE.available,
              }}
              fiches={loaded.fiches}
              initialKind={initialKind}
              initialFiche={initialFiche}
            />
          </Panel>
          <Panel
            title="Mes envois"
            subtitle="Les licences et les codes que vous avez remis à vos clients"
          >
            <StockHistory items={loaded.items} />
          </Panel>
        </div>
      )}
    </>
  );
}

async function load(actor: StockActor) {
  const [counts, items, clients] = await Promise.all([
    getStockCounts(),
    listItems(actor),
    listClients(actor, { state: "active" }),
  ]);
  return {
    counts,
    items,
    fiches: clients.slice(0, 200).map((client) => ({
      id: client.id,
      name: `${client.firstName} ${client.lastName}`,
      phone: client.phone,
    })),
  };
}
