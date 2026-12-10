import { AbsenceSection } from "@/components/admin/availability-summary";
import { dayOf } from "@/lib/availability/rules";
import {
  Money,
  Panel,
  ResponsiveTable,
  RowLink,
  StatusBadge,
  type Column,
} from "@/components/admin/ui";
import type { AssistantOverview, TeamOrderRow } from "@/lib/team/queries";
import { percentLabel } from "@/lib/assistant/commission";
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
  value: React.ReactNode;
  detail?: React.ReactNode;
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
  availabilityControls,
  now = new Date(),
}: {
  assistant: AssistantOverview;
  actions?: React.ReactNode;
  /** « Mettre en pause » / « Réactiver », à côté de l'état de disponibilité. */
  availabilityControls?: React.ReactNode;
  now?: Date;
}) {
  const { orders, chases, clients, commission } = assistant;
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
      <AbsenceSection
        absences={assistant.absences ?? []}
        today={dayOf(now)}
        controls={availabilityControls}
      />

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
          value={<Money amount={orders.amountCreated} />}
          detail={`dont payé : ${formatPrice(orders.amountPaid)}`}
        />
        <Tile
          label="Relances notées"
          value={chases.total}
          detail={`Aujourd'hui ${chases.today} · 7 j ${chases.last7Days} · 30 j ${chases.last30Days}`}
        />
      </div>

      {commission && commission.rateBp > 0 ? (
        <div className="mt-5">
          <h3 className="text-ink mb-3 text-sm font-semibold">
            Commission ({percentLabel(commission.rateBp)})
          </h3>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile
              label="Gagnée"
              value={<Money amount={commission.earned} />}
              detail="Depuis le début"
            />
            <Tile label="Versée" value={<Money amount={commission.paid} />} />
            <Tile
              label={
                commission.balance < 0 ? "Avance à déduire" : "Reste à verser"
              }
              value={<Money amount={Math.abs(commission.balance)} />}
              detail={
                commission.balance > 0
                  ? "À payer à l'assistant"
                  : commission.balance < 0
                    ? "Versé en avance"
                    : "Tout est à jour"
              }
            />
            <Tile
              label="Détail et versements"
              value="→"
              detail={
                <RowLink href={"/admin/equipe/" + assistant.id + "/commission"}>
                  Ouvrir la commission
                </RowLink>
              }
            />
          </div>
        </div>
      ) : null}

      <div className="mt-5">
        <h3 className="text-ink mb-3 text-sm font-semibold">
          Clients WhatsApp enregistrés
        </h3>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile
            label="Fiches"
            value={clients.summary.active}
            detail={`Aujourd'hui ${clients.summary.today} · 7 j ${clients.summary.last7Days} · 30 j ${clients.summary.last30Days}`}
          />
          <Tile
            label="Montant déclaré"
            value={<Money amount={clients.summary.declaredAmount} />}
            detail="Somme des montants saisis sur ses fiches"
          />
          <Tile
            label="E-mails envoyés"
            value={clients.summary.emailsSent}
            detail={`${clients.summary.withEmail} fiche${clients.summary.withEmail > 1 ? "s" : ""} avec adresse`}
          />
          <Tile label="Reçus établis" value={clients.summary.receipts} />
        </div>
        {clients.recent.length > 0 ? (
          <ul className="divide-line mt-3 divide-y">
            {clients.recent.map((client) => (
              <li
                key={client.id}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2 text-sm"
              >
                <RowLink href={`/admin/clients-whatsapp/${client.id}`}>
                  {client.firstName} {client.lastName}
                </RowLink>
                <span className="text-ink-soft text-[0.8125rem]">
                  {client.serviceName}
                  {client.amountPaid
                    ? ` · ${formatPrice(client.amountPaid)}`
                    : ""}{" "}
                  · {timeAgo(client.createdAt, now)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-soft mt-3 text-sm">
            Aucun client enregistré pour l&apos;instant.
          </p>
        )}
        {clients.summary.total > 0 ? (
          <p className="mt-2 text-sm">
            <RowLink href={`/admin/clients-whatsapp?assistant=${assistant.id}`}>
              Voir toutes ses fiches
            </RowLink>
          </p>
        ) : null}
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
