import type { Metadata } from "next";
import { AdminHeader, ActionButton } from "@/components/admin/ui";
import { OrderCards } from "@/components/assistant/order-cards";
import { IconPlus } from "@/components/icons";
import { requireAssistantView } from "@/lib/auth/dal";
import { listAssistantOrders } from "@/lib/assistant/queries";

export const metadata: Metadata = { title: "Mes commandes" };
export const dynamic = "force-dynamic";

/** Les commandes manuelles créées par cet assistant, et seulement elles. */
export default async function AssistantOrdersPage({
  searchParams,
}: PageProps<"/assistant/commandes">) {
  const assistant = await requireAssistantView();
  const { cree } = await searchParams;
  const rows = await listAssistantOrders(assistant.id);
  const paid = rows.filter((row) => row.status === "PAYE").length;
  const waiting = rows.filter(
    (row) => row.status === "EN_ATTENTE" || row.status === "ECHOUE",
  ).length;

  return (
    <>
      <AdminHeader
        title="Mes commandes"
        subtitle={
          rows.length === 0
            ? "Les commandes manuelles que vous créez apparaissent ici."
            : `${rows.length} commande${rows.length > 1 ? "s" : ""} créée${rows.length > 1 ? "s" : ""} : ${paid} payée${paid > 1 ? "s" : ""}, ${waiting} en attente de paiement.`
        }
        actions={
          <ActionButton
            href="/assistant/commandes/nouvelle"
            variant="primary"
            icon={<IconPlus />}
          >
            Nouvelle commande
          </ActionButton>
        }
      />
      {typeof cree === "string" && /^[0-9A-F]{8}$/.test(cree) ? (
        <p
          role="status"
          className="bg-success-bg text-success-text mb-5 rounded-md px-4 py-3 text-sm"
        >
          Commande {cree} créée. Elle attend le paiement du client : dès
          qu&apos;il vous a payé, cliquez sur « Le client a payé » ci-dessous.
        </p>
      ) : null}
      <OrderCards
        rows={rows}
        chaseActions={false}
        assistantId={assistant.id}
        empty={{
          title: "Aucune commande créée",
          description:
            "Créez une commande manuelle pour un client qui paie en direct.",
        }}
      />
    </>
  );
}
