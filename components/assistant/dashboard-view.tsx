import Link from "next/link";
import {
  ActionButton,
  AdminHeader,
  EmptyState,
  Money,
  Panel,
  SegmentedLinks,
  StatTile,
} from "@/components/admin/ui";
import { OrderCards } from "@/components/assistant/order-cards";
import { RevenueSplitChart } from "@/components/assistant/revenue-split-chart";
import {
  IconCoche,
  IconCommande,
  IconGroupe,
  IconPlus,
  IconPortefeuille,
  IconWhatsapp,
} from "@/components/icons";
import { sharesOf, trendOf } from "@/lib/admin/dashboard-math";
import { percentLabel } from "@/lib/assistant/commission";
import { PERIODS, type Period } from "@/lib/assistant/dashboard";
import type { AssistantDashboardData } from "@/lib/assistant/dashboard-queries";
import { formatDate, formatPrice, timeAgo } from "@/lib/format";

/** Adresses des pages voisines : fournies par la page (l'assistant et le propriétaire n'ont pas les mêmes). */
export type DashboardLinks = {
  /** Page « À relancer » (assistant seulement). */
  followUps?: string;
  newClient?: string;
  newOrder?: string;
  /** Début de l'adresse des fiches clients : `${clientBase}/<id>`. */
  clientBase: string;
  clientList: string;
  orderList?: string;
  /** Page « Ma commission » (assistant) ou commission de cet assistant (propriétaire). */
  commission?: string;
};

function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-label={label}
        className="bg-brand-50 h-3 w-full overflow-hidden rounded-full"
      >
        <div
          className="bg-brand h-full rounded-full transition-[width] duration-300"
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}

function Line({
  label,
  value,
  strong,
}: {
  label: string;
  value: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <li className="flex items-baseline justify-between gap-3 py-2 text-sm first:pt-0 last:pb-0">
      <span className="text-ink-soft">{label}</span>
      <span
        className={`tabular text-right ${strong ? "text-ink font-semibold" : "text-ink"}`}
      >
        {value}
      </span>
    </li>
  );
}

/**
 * Tableau de bord d'un assistant : chiffre d'affaires de ses commandes manuelles et de ses
 * clients WhatsApp, progression par rapport à la période précédente, relances et activité.
 * Affichage seul (aucun accès à la base). Le même composant sert l'assistant (`mode="assistant"`,
 * avec ses commandes à relancer et ses boutons d'action) et le propriétaire (`mode="owner"`,
 * lecture seule). Il n'écrit aucune adresse lui-même.
 */
export function AssistantDashboardView({
  data,
  period,
  basePath,
  mode,
  links,
  title,
  subtitle,
  back,
  tabs,
  now = new Date(),
}: {
  data: AssistantDashboardData;
  period: Period;
  basePath: string;
  mode: "assistant" | "owner";
  links: DashboardLinks;
  title: string;
  subtitle?: string;
  back?: { href: string; label: string };
  /** Onglets du propriétaire (tableau de bord, commission, licences). */
  tabs?: React.ReactNode;
  now?: Date;
}) {
  const {
    dashboard: d,
    topFollowUps,
    recentClients,
    recentSales,
    commission,
  } = data;
  const compared =
    period.days === 1
      ? "par rapport à hier"
      : `par rapport aux ${period.days} jours précédents`;
  const [manualShare, whatsappShare] = sharesOf([
    d.revenue.manual.current,
    d.revenue.whatsapp.current,
  ]);
  const periodText =
    period.days === 1
      ? `Aujourd'hui, ${formatDate(d.period.to)}`
      : `Du ${formatDate(d.period.from)} au ${formatDate(d.period.to)}`;

  return (
    <>
      <AdminHeader
        back={back}
        title={title}
        subtitle={subtitle ? `${subtitle} · ${periodText}` : periodText}
        actions={
          mode === "assistant" ? (
            <>
              {links.newClient ? (
                <ActionButton
                  href={links.newClient}
                  variant="primary"
                  icon={<IconPlus />}
                >
                  Nouveau client
                </ActionButton>
              ) : null}
              {links.newOrder ? (
                <ActionButton
                  href={links.newOrder}
                  variant="secondary"
                  icon={<IconCommande />}
                >
                  Nouvelle commande
                </ActionButton>
              ) : null}
            </>
          ) : undefined
        }
      />

      {tabs ? <div className="mb-5">{tabs}</div> : null}

      <div className="mb-5">
        <SegmentedLinks
          label="Période"
          items={PERIODS.map((item) => ({
            href:
              item.key === "30" ? basePath : `${basePath}?periode=${item.key}`,
            label: item.label,
            active: item.days === period.days,
          }))}
        />
      </div>

      {/* Chiffre d'affaires */}
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile
          tone="tint"
          label="Chiffre d'affaires total"
          value={<Money amount={d.revenue.total.current} />}
          icon={<IconPortefeuille size={18} />}
          trend={d.revenue.total.trend ?? undefined}
          hint={
            d.revenue.total.trend ? undefined : "Rien sur la période précédente"
          }
        />
        <StatTile
          label="Commandes manuelles payées"
          value={<Money amount={d.revenue.manual.current} />}
          icon={<IconCommande size={18} />}
          trend={d.revenue.manual.trend ?? undefined}
          hint={
            d.revenue.manual.current > 0
              ? `${manualShare} % du total · ${d.orders.paid} payée${d.orders.paid > 1 ? "s" : ""}`
              : `${d.orders.paid} payée${d.orders.paid > 1 ? "s" : ""}`
          }
        />
        <StatTile
          label="Clients WhatsApp"
          value={<Money amount={d.revenue.whatsapp.current} />}
          icon={<IconWhatsapp size={18} />}
          trend={d.revenue.whatsapp.trend ?? undefined}
          hint={
            d.revenue.whatsapp.current > 0
              ? `${whatsappShare} % du total`
              : undefined
          }
        />
      </div>

      {commission ? (
        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatTile
            label={`Ma commission · ${percentLabel(commission.rateBp)}`}
            value={<Money amount={commission.period} />}
            icon={<IconPortefeuille size={18} />}
            trend={
              trendOf(commission.period, commission.previous, compared) ??
              undefined
            }
            href={links.commission}
          />
          <StatTile
            tone={
              commission.balance < 0
                ? "alert"
                : commission.balance > 0
                  ? "success"
                  : "default"
            }
            label={
              commission.balance < 0 ? "Avance à déduire" : "Reste à verser"
            }
            value={<Money amount={Math.abs(commission.balance)} />}
            hint={
              commission.balance > 0
                ? "à recevoir du propriétaire"
                : commission.balance < 0
                  ? "versé en avance"
                  : "tout est à jour"
            }
            href={links.commission}
          />
          <StatTile
            label="Commission à venir"
            value={<Money amount={commission.upcoming} />}
            hint="si les commandes en attente sont payées"
            href={links.commission}
          />
        </div>
      ) : null}

      <Panel
        title="Évolution du chiffre d'affaires"
        subtitle={period.days > 30 ? "Par groupes de 3 jours" : "Jour par jour"}
        className="mb-6"
      >
        <RevenueSplitChart buckets={d.chart} />
      </Panel>

      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Relances et progression */}
        <Panel
          title="Relances"
          subtitle="Les paiements non terminés depuis au moins une heure"
          viewAll={
            links.followUps
              ? { href: links.followUps, label: "Tout voir" }
              : undefined
          }
        >
          {d.followUps.progress === null ? (
            <p className="text-ink-soft text-sm">
              Rien à relancer pour l&apos;instant.
            </p>
          ) : (
            <div className="mb-4">
              <p className="text-ink mb-2 text-sm font-medium">
                Aujourd&apos;hui : {d.followUps.chasedToday} relancée
                {d.followUps.chasedToday > 1 ? "s" : ""} sur{" "}
                {d.followUps.chasedToday + d.followUps.toDo}
                <span className="text-ink-faint font-normal">
                  {" "}
                  ({d.followUps.progress} %)
                </span>
              </p>
              <Progress
                value={d.followUps.progress}
                label="Relances faites aujourd'hui"
              />
            </div>
          )}
          <ul className="divide-line divide-y">
            <Line
              label="À relancer en ce moment"
              value={d.followUps.due}
              strong
            />
            <Line label="Jamais relancées" value={d.followUps.neverChased} />
            <Line
              label={`Commandes relancées (${period.label.toLowerCase()})`}
              value={
                <>
                  {d.followUps.chased.current}
                  {d.followUps.chased.trend ? (
                    <span className="text-ink-faint text-xs">
                      {" "}
                      · {d.followUps.chased.trend.text}
                    </span>
                  ) : null}
                </>
              }
            />
            <Line
              label="Payées après votre relance"
              value={
                d.followUps.recoveredCount > 0
                  ? `${d.followUps.recoveredCount} · ${formatPrice(d.followUps.recoveredAmount)}`
                  : "0"
              }
            />
            <Line
              label="Taux de réussite"
              value={
                d.followUps.successRate === null
                  ? "—"
                  : `${d.followUps.successRate} %`
              }
            />
          </ul>
          <p className="text-ink-faint mt-3 text-xs">
            « Payées après relance » est un suivi : ces montants ne sont pas
            ajoutés au chiffre d&apos;affaires ci-dessus.
          </p>
        </Panel>

        {/* Activité */}
        <Panel title="Activité" subtitle={periodText}>
          <ul className="divide-line divide-y">
            <Line
              label="Commandes manuelles créées"
              value={
                <>
                  {d.orders.created.current}
                  {d.orders.created.trend ? (
                    <span className="text-ink-faint text-xs">
                      {" "}
                      · {d.orders.created.trend.text}
                    </span>
                  ) : null}
                </>
              }
              strong
            />
            <Line
              label="En attente de paiement (toutes dates)"
              value={`${d.orders.waiting} · ${formatPrice(d.orders.waitingAmount)}`}
            />
            <Line
              label="Clients WhatsApp enregistrés"
              value={
                <>
                  {d.clients.registered.current}
                  {d.clients.registered.trend ? (
                    <span className="text-ink-faint text-xs">
                      {" "}
                      · {d.clients.registered.trend.text}
                    </span>
                  ) : null}
                </>
              }
              strong
            />
            <Line
              label="… avec une adresse e-mail"
              value={d.clients.withEmail}
            />
            <Line label="… avec un reçu établi" value={d.clients.receipts} />
          </ul>
        </Panel>
      </div>

      {mode === "assistant" && links.followUps ? (
        <Panel
          title="À relancer en priorité"
          subtitle="Les clients jamais relancés d'abord"
          viewAll={{ href: links.followUps, label: "Tout voir" }}
          className="mb-6"
        >
          <OrderCards
            rows={topFollowUps}
            chaseActions
            now={now}
            empty={{
              title: "Rien à relancer pour l'instant",
              description:
                "Les commandes dont le paiement n'est pas terminé apparaissent ici au bout d'une heure.",
            }}
          />
        </Panel>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel
          title="Derniers clients WhatsApp"
          viewAll={{ href: links.clientList, label: "Tout voir" }}
        >
          {recentClients.length === 0 ? (
            <EmptyState
              compact
              icon={<IconGroupe />}
              title="Aucun client enregistré"
              description="Les clients que vous guidez sur WhatsApp apparaissent ici."
            />
          ) : (
            <ul className="divide-line divide-y">
              {recentClients.map((client) => (
                <li
                  key={client.id}
                  className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2.5 first:pt-0 last:pb-0"
                >
                  <Link
                    href={`${links.clientBase}/${client.id}`}
                    className="text-brand-text min-w-0 text-sm font-semibold underline-offset-4 hover:underline"
                  >
                    {client.firstName} {client.lastName}
                  </Link>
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
          )}
        </Panel>

        <Panel
          title="Dernières ventes"
          subtitle="Vos commandes manuelles payées"
          viewAll={
            links.orderList
              ? { href: links.orderList, label: "Tout voir" }
              : undefined
          }
        >
          {recentSales.length === 0 ? (
            <EmptyState
              compact
              icon={<IconCoche />}
              title="Aucune vente pour l'instant"
              description="Une commande manuelle apparaît ici une fois son paiement confirmé."
            />
          ) : (
            <ul className="divide-line divide-y">
              {recentSales.map((sale) => (
                <li
                  key={sale.id}
                  className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2.5 first:pt-0 last:pb-0"
                >
                  <span className="text-ink min-w-0 text-sm font-semibold">
                    {sale.clientName}
                  </span>
                  <span className="text-ink-soft text-[0.8125rem]">
                    {sale.productName} ·{" "}
                    <span className="tabular">{formatPrice(sale.amount)}</span>{" "}
                    · {timeAgo(sale.paidAt, now)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
