import {
  Panel,
  ResponsiveTable,
  RowLink,
  StatusBadge,
  type Column,
} from "@/components/admin/ui";
import type { AssistantOverview, TeamOrderRow } from "@/lib/team/queries";
import {
  formatDate,
  formatPrice,
  formatShortDateTime,
  timeAgo,
} from "@/lib/format";
import { ORDER_STATUS_LABELS } from "@/lib/status-labels";

function Tile({
  label,
  value,
  detail,
}: {
  label: string;
  value: string | number;
  detail?: string;
}) {
  return (
    <div className="border-line bg-paper-raised rounded-xl border p-4">
      <p className="text-ink-faint text-xs tracking-wide uppercase">{label}</p>
      <p className="text-ink tabular mt-1 text-[1.625rem] leading-none font-semibold">
        {value}
      </p>
      {detail ? <p className="text-ink-soft mt-2 text-xs">{detail}</p> : null}
    </div>
  );
}

const orderColumns: Column<TeamOrderRow>[] = [
  {
    header: "Commande",
    cell: (row) => (
      <RowLink href={`/admin/commandes/${row.id}`}>{row.ref}</RowLink>
    ),
  },
  { header: "Client", cell: (row) => row.clientName },
  { header: "Produit", cell: (row) => row.productName, hideOnMobile: true },
  {
    header: "Montant",
    right: true,
    cell: (row) => <span className="tabular">{formatPrice(row.amount)}</span>,
  },
  {
    header: "Statut",
    cell: (row) => {
      const status = ORDER_STATUS_LABELS[row.status];
      return <StatusBadge label={status.label} variant={status.variant} />;
    },
  },
  { header: "Créée le", cell: (row) => formatShortDateTime(row.createdAt) },
];

/**
 * Ce qu'un assistant a fait, pour le propriétaire : commandes manuelles créées (par
 * période, payées ou en attente, montants), relances notées, dernière activité, et ses
 * dernières commandes. `actions` : le bouton « Retirer » (absent des fixtures).
 */
export function AssistantCard({
  assistant,
  actions,
  now = new Date(),
}: {
  assistant: AssistantOverview;
  actions?: React.ReactNode;
  now?: Date;
}) {
  const { orders, chases } = assistant;
  return (
    <Panel
      title={assistant.name}
      subtitle={
        <>
          {assistant.email ?? "—"} · assistant depuis le{" "}
          {formatDate(assistant.joinedAt)}
          {assistant.lastActivity
            ? ` · dernière activité ${timeAgo(assistant.lastActivity, now)}`
            : " · aucune activité pour l'instant"}
        </>
      }
      actions={actions}
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile
          label="Commandes créées"
          value={orders.total}
          detail={`Aujourd'hui ${orders.today} · 7 j ${orders.last7Days} · 30 j ${orders.last30Days}`}
        />
        <Tile
          label="Payées / en attente"
          value={`${orders.paid} / ${orders.waiting}`}
          detail="Le paiement reste à confirmer pour celles en attente"
        />
        <Tile
          label="Montant créé"
          value={formatPrice(orders.amountCreated)}
          detail={`dont payé : ${formatPrice(orders.amountPaid)}`}
        />
        <Tile
          label="Relances notées"
          value={chases.total}
          detail={`Aujourd'hui ${chases.today} · 7 j ${chases.last7Days} · 30 j ${chases.last30Days}`}
        />
      </div>

      {assistant.recent.length > 0 ? (
        <div className="mt-5">
          <h3 className="text-ink mb-3 text-sm font-semibold">
            Dernières commandes créées
          </h3>
          <ResponsiveTable
            columns={orderColumns}
            rows={assistant.recent}
            rowKey={(row) => row.id}
          />
        </div>
      ) : (
        <p className="text-ink-soft mt-5 text-sm">
          Aucune commande créée pour l&apos;instant.
        </p>
      )}
    </Panel>
  );
}
