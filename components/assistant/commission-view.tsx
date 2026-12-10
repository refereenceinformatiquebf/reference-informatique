import type { ReactNode } from "react";
import {
  ActionButton,
  AdminHeader,
  EmptyState,
  Money,
  Panel,
  ResponsiveTable,
  SegmentedLinks,
  StatTile,
  StatusBadge,
  type Column,
} from "@/components/admin/ui";
import { IconPdf, IconPortefeuille } from "@/components/icons";
import { trendOf } from "@/lib/admin/dashboard-math";
import {
  linesOfMonth,
  monthLabel,
  percentLabel,
  rowForMonth,
  selfValidatedTotals,
  type MonthRow,
  type StatementLine,
} from "@/lib/assistant/commission";
import type { CommissionData } from "@/lib/assistant/commission-server";
import { formatDate, formatPrice } from "@/lib/format";

const shortDay = (iso: string) => formatDate(`${iso}T00:00:00Z`);

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Page « Commission » d'un assistant : taux, commission du mois, gagné, versé, reste à verser, détail
 * ligne par ligne et versements. Affichage seul (aucun accès à la base). Le même composant sert
 * l'assistant (`mode="assistant"`) et le propriétaire (`mode="owner"`, avec ses formulaires dans
 * `children` et un bouton d'annulation par versement dans `payoutActions`). Il n'écrit aucune
 * adresse lui-même : la page les fournit.
 */
export function CommissionView({
  data,
  month,
  basePath,
  pdfHref,
  mode,
  title,
  subtitle,
  back,
  tabs,
  children,
  payoutActions,
}: {
  data: CommissionData;
  month: string;
  basePath: string;
  pdfHref: string;
  mode: "assistant" | "owner";
  title: string;
  subtitle?: string;
  back?: { href: string; label: string };
  /** Onglets du propriétaire (tableau de bord, commission, licences). */
  tabs?: ReactNode;
  /** Formulaires du propriétaire (taux, versement). */
  children?: ReactNode;
  payoutActions?: (payoutId: string) => ReactNode;
}) {
  const { statement, lines, payouts, steps, currentRateBp, upcoming } = data;
  const row = rowForMonth(statement, month);
  const previous = rowForMonth(statement, previousMonth(month));
  const monthLines = linesOfMonth(lines, month);
  // Ventes dont le paiement a été noté à la main par l'assistant : à comparer avec le Mobile Money.
  const validated = selfValidatedTotals(monthLines);
  const who = mode === "owner" ? title.trim().split(/\s+/)[0] : "vous";
  const trend = trendOf(
    row.commission,
    previous.commission,
    "par rapport au mois précédent",
  );
  const recent = statement.months.slice(-6).reverse();
  const advance = statement.totals.balance < 0;

  const monthColumns: Column<MonthRow>[] = [
    {
      header: "Mois",
      cell: (r) => (
        <a
          href={`${basePath}?mois=${r.month}`}
          className="text-brand-text font-semibold underline-offset-4 hover:underline"
        >
          {capital(monthLabel(r.month))}
        </a>
      ),
    },
    {
      header: "Commandes",
      right: true,
      hideOnMobile: true,
      cell: (r) => <span className="tabular">{formatPrice(r.manual)}</span>,
    },
    {
      header: "WhatsApp",
      right: true,
      hideOnMobile: true,
      cell: (r) => <span className="tabular">{formatPrice(r.whatsapp)}</span>,
    },
    {
      header: "Commission",
      right: true,
      cell: (r) => (
        <span className="tabular font-semibold">
          {formatPrice(r.commission)}
        </span>
      ),
    },
    {
      header: "Versé",
      right: true,
      hideOnMobile: true,
      cell: (r) => <span className="tabular">{formatPrice(r.paid)}</span>,
    },
    {
      header: "Solde",
      right: true,
      cell: (r) => (
        <span className={`tabular ${r.balance < 0 ? "text-warning-text" : ""}`}>
          {formatPrice(r.balance)}
        </span>
      ),
    },
  ];

  const lineColumns: Column<StatementLine>[] = [
    { header: "Date", cell: (l) => shortDay(l.date) },
    {
      header: "Type",
      hideOnMobile: true,
      cell: (l) => (
        <StatusBadge
          label={l.kind === "COMMANDE" ? "Commande" : "WhatsApp"}
          variant={l.kind === "COMMANDE" ? "neutral" : "success"}
        />
      ),
    },
    {
      header: "Désignation",
      cell: (l) => (
        <span className="break-words">
          {l.label}
          {l.validation ? (
            <span className="mt-1 flex flex-wrap items-center justify-end gap-x-2 gap-y-0.5 md:justify-start">
              <StatusBadge
                label={
                  l.validation.byThisAssistant
                    ? `Validée par ${who}`
                    : "Validée par un autre assistant"
                }
                variant="warning"
              />
              {l.validation.note ? (
                <span className="text-ink-faint text-xs">
                  {l.validation.note}
                </span>
              ) : null}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      header: "Montant",
      right: true,
      cell: (l) => <span className="tabular">{formatPrice(l.amount)}</span>,
    },
    {
      header: "Taux",
      right: true,
      hideOnMobile: true,
      cell: (l) => percentLabel(l.rateBp),
    },
    {
      header: "Commission",
      right: true,
      cell: (l) => (
        <span className="tabular font-semibold">
          {formatPrice(l.commission)}
        </span>
      ),
    },
  ];

  return (
    <>
      <AdminHeader
        back={back}
        title={title}
        subtitle={subtitle}
        actions={
          <ActionButton
            href={pdfHref}
            variant="secondary"
            icon={<IconPdf />}
            plain
            newTab
          >
            Relevé de {monthLabel(month)} (PDF)
          </ActionButton>
        }
      />

      {tabs ? <div className="mb-5">{tabs}</div> : null}

      {children ? <div className="mb-6 grid gap-6">{children}</div> : null}

      {recent.length > 1 ? (
        <div className="mb-5">
          <SegmentedLinks
            label="Mois"
            items={recent
              .slice()
              .reverse()
              .map((r) => ({
                href: `${basePath}?mois=${r.month}`,
                label: capital(monthLabel(r.month)),
                active: r.month === month,
              }))}
          />
        </div>
      ) : null}

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile
          tone="tint"
          label={`Commission de ${monthLabel(month)}`}
          value={<Money amount={row.commission} />}
          icon={<IconPortefeuille size={18} />}
          trend={trend ?? undefined}
          hint={
            row.base > 0
              ? `sur ${formatPrice(row.base)} de chiffre d'affaires`
              : "Aucune vente ce mois-ci"
          }
        />
        <StatTile
          label="Gagnée depuis le début"
          value={<Money amount={statement.totals.commission} />}
          hint={`dont déjà versé : ${formatPrice(statement.totals.paid)}`}
        />
        <StatTile
          tone={
            advance
              ? "alert"
              : statement.totals.balance > 0
                ? "success"
                : "default"
          }
          label={advance ? "Avance à déduire" : "Reste à verser"}
          value={<Money amount={Math.abs(statement.totals.balance)} />}
          hint={
            advance
              ? "versé en avance sur les prochaines commissions"
              : statement.totals.balance > 0
                ? "à recevoir du propriétaire"
                : "tout est à jour"
          }
        />
      </div>
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile
          label="Taux de commission"
          value={currentRateBp > 0 ? percentLabel(currentRateBp) : "—"}
          hint={
            currentRateBp > 0
              ? `en vigueur depuis le ${shortDay(currentSince(steps))}`
              : "Aucun taux défini pour l'instant"
          }
        />
        <StatTile
          label="Commission à venir"
          value={<Money amount={upcoming.commission} />}
          hint={
            upcoming.count > 0
              ? `${upcoming.count} commande${upcoming.count > 1 ? "s" : ""} en attente de paiement (${formatPrice(upcoming.amount)})`
              : "Aucune commande en attente"
          }
        />
        <StatTile
          label="Chiffre d'affaires du mois"
          value={<Money amount={row.base} />}
          hint={`commandes ${formatPrice(row.manual)} · WhatsApp ${formatPrice(row.whatsapp)}`}
        />
      </div>

      <Panel
        title="Récapitulatif mois par mois"
        subtitle="Du plus récent au plus ancien"
        className="mb-6"
      >
        <ResponsiveTable
          columns={monthColumns}
          rows={statement.months.slice().reverse()}
          rowKey={(r) => r.month}
        />
      </Panel>

      <Panel
        title={`Détail de ${monthLabel(month)}`}
        subtitle="Une ligne par commande payée ou par client WhatsApp"
        className="mb-6"
      >
        {monthLines.length === 0 ? (
          <EmptyState
            compact
            icon={<IconPortefeuille />}
            title="Aucune vente ce mois-ci"
            description="Les commandes payées et les clients WhatsApp avec un montant apparaissent ici."
          />
        ) : (
          <>
            <ResponsiveTable
              columns={lineColumns}
              rows={monthLines}
              rowKey={(l) => `${l.kind}-${l.ref}`}
            />
            <p className="text-ink mt-3 text-right text-sm">
              Total du mois :{" "}
              <span className="tabular font-semibold">
                {formatPrice(row.base)}
              </span>{" "}
              → commission{" "}
              <span className="tabular font-semibold">
                {formatPrice(row.commission)}
              </span>
            </p>
            {validated.count > 0 ? (
              <p
                role="note"
                className="bg-warning-bg text-warning-text mt-3 rounded-md px-3 py-2 text-sm"
              >
                {validated.count === 1
                  ? "1 vente de ce mois a été validée"
                  : `${validated.count} ventes de ce mois ont été validées`}{" "}
                par {who} :{" "}
                <span className="tabular font-semibold">
                  {formatPrice(validated.amount)}
                </span>
                .
                {mode === "owner"
                  ? " Comparez avec votre compte Mobile Money."
                  : ""}
              </p>
            ) : null}
          </>
        )}
      </Panel>

      <Panel
        title="Versements"
        subtitle="Les sommes déjà reçues"
        className="mb-6"
      >
        {payouts.length === 0 ? (
          <EmptyState
            compact
            icon={<IconPortefeuille />}
            title="Aucun versement pour l'instant"
            description="Chaque versement du propriétaire apparaît ici, avec sa date et son mode."
          />
        ) : (
          <ul className="divide-line divide-y">
            {payouts.map((payout) => (
              <li
                key={payout.id}
                className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p
                    className={`text-sm font-semibold ${payout.voidedAt ? "text-ink-faint line-through" : "text-ink"}`}
                  >
                    {shortDay(payout.paidOn.toISOString().slice(0, 10))} ·{" "}
                    {payout.method ?? "—"}
                  </p>
                  {payout.note ? (
                    <p className="text-ink-soft text-[0.8125rem] break-words">
                      {payout.note}
                    </p>
                  ) : null}
                  {payout.voidedAt ? (
                    <p className="text-warning-text text-xs">
                      Annulé : {payout.voidReason}
                    </p>
                  ) : null}
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`tabular text-sm font-semibold ${payout.voidedAt ? "text-ink-faint line-through" : "text-ink"}`}
                  >
                    {formatPrice(payout.amount)}
                  </span>
                  {mode === "owner" && !payout.voidedAt && payoutActions
                    ? payoutActions(payout.id)
                    : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Comment est calculée la commission ?">
        <ul className="text-ink-soft list-disc space-y-1.5 pl-5 text-sm">
          <li>
            La commission est de{" "}
            <strong className="text-ink">
              {currentRateBp > 0 ? percentLabel(currentRateBp) : "—"}
            </strong>{" "}
            de tout ce qui est encaissé grâce à{" "}
            {mode === "owner" ? "cet assistant" : "vous"} : les commandes
            manuelles
            <strong className="text-ink"> payées</strong> et les montants des
            clients WhatsApp.
          </li>
          <li>
            Une commande compte à sa date de paiement ; un client WhatsApp, à la
            date du paiement saisie sur sa fiche.
          </li>
          <li>
            Les commandes en attente, échouées, annulées ou remboursées ne
            comptent pas, ni les fiches archivées.
          </li>
          <li>
            Chaque ligne est arrondie au franc : le relevé s&apos;additionne
            exactement.
          </li>
          <li>
            Un changement de taux ne s&apos;applique qu&apos;à partir de sa date
            : le passé ne bouge jamais.
          </li>
        </ul>
      </Panel>
    </>
  );
}

function previousMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** Date de début de l'étape de taux en vigueur (la plus récente déjà commencée). */
function currentSince(steps: CommissionData["steps"]): string {
  const today = new Date().toISOString().slice(0, 10);
  return (
    steps.filter((step) => step.effectiveFrom <= today).at(-1)?.effectiveFrom ??
    today
  );
}
