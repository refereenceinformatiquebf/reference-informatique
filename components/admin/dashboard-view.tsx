import { AdminAction } from "@/components/admin/admin-action";
import type { OrderLine } from "@/components/admin/order-lines";
import { RevenueChart } from "@/components/admin/revenue-chart";
import {
  ActionButton,
  AdminHeader,
  EmptyState,
  ListRow,
  ListRows,
  Money,
  Panel,
  SplitGrid,
  StatTile,
  StatusChip,
  type ChipStatus,
  type RowTone,
} from "@/components/admin/ui";
import {
  IconActualisation,
  IconCle,
  IconCoche,
  IconCommande,
  IconCroix,
  IconDevis,
  IconGroupe,
  IconHorloge,
  IconLivraison,
  IconMessage,
  IconPack,
  IconPlus,
  IconWhatsapp,
} from "@/components/icons";
import { validateOrderManuallyAction } from "@/lib/actions/admin/orders";
import { AbsenceBanner } from "@/components/admin/availability-summary";
import { barWidths, sharesOf, trendOf } from "@/lib/admin/dashboard-math";
import { dayOf, type Absence } from "@/lib/availability/rules";
import { formatPrice, formatShortDateTime, timeAgo } from "@/lib/format";

export type DashboardViewData = {
  revenue: {
    today: number;
    yesterday: number;
    week: number;
    weekPrev: number;
    month: number;
    monthPrev: number;
    total: number;
  };
  orders: {
    paid30: number;
    created30: number;
    pending: number;
    cancelled30: number;
    paidTotal: number;
  };
  averageBasket: number;
  conversion: number;
  newCustomers: number;
  todo: {
    toPrepare: number;
    enRoute: number;
    pendingWhatsapp: number;
    quotes: number;
    messages: number;
  };
  chart: { date: string; total: number; count: number }[];
  latest: OrderLine[];
  pendingOver1h: OrderLine[];
  channels: {
    channel: "BOUTIQUE" | "WHATSAPP";
    count: number;
    total: number;
  }[];
  topProducts: { name: string; units: number; total: number }[];
  countries: { name: string; count: number }[];
  lastWebhookAt: Date | null;
  /** Assistants : ce qu'ils ont créé (absent ou vide : la carte « Équipe » n'est pas affichée). */
  team?: {
    id: string;
    name: string;
    absences?: Absence[];
    today: number;
    last7Days: number;
    last30Days: number;
    total: number;
    paid: number;
    waiting: number;
    /** Commission à verser (négatif : avance) ; null si aucun taux n'est défini. */
    commissionBalance: number | null;
    /** Clients WhatsApp enregistrés par cet assistant. */
    clients: {
      active: number;
      today: number;
      last7Days: number;
      amount: number;
      emails: number;
      receipts: number;
    };
  }[];
};

const ROW_LOOK: Record<
  OrderLine["status"],
  { tone: RowTone; chip: ChipStatus; label: string }
> = {
  PAYE: { tone: "success", chip: "success", label: "Payé" },
  EN_ATTENTE: { tone: "neutral", chip: "pending", label: "En attente" },
  ECHOUE: { tone: "danger", chip: "failed", label: "Échoué" },
  ANNULE: { tone: "danger", chip: "failed", label: "Annulé" },
  REMBOURSE: { tone: "brand", chip: "refunded", label: "Remboursé" },
};

function RowIcon({ status }: { status: OrderLine["status"] }) {
  if (status === "PAYE") return <IconPlus />;
  if (status === "EN_ATTENTE") return <IconHorloge />;
  if (status === "REMBOURSE") return <IconActualisation />;
  return <IconCroix />;
}

/** Commande de la liste « récentes » : paiement, état et actions en ligne (Valider, relance WhatsApp). */
function OrderRow({ order }: { order: OrderLine }) {
  const look = ROW_LOOK[order.status];
  const unpaid = order.status === "EN_ATTENTE" || order.status === "ECHOUE";
  return (
    <ListRow
      tone={look.tone}
      icon={<RowIcon status={order.status} />}
      title={order.clientName}
      href={`/admin/commandes/${order.id}`}
      meta={`${order.productName} · ${formatShortDateTime(order.createdAt)}`}
      amount={
        order.status === "PAYE"
          ? `+${formatPrice(order.amount)}`
          : formatPrice(order.amount)
      }
      status={<StatusChip status={look.chip} label={look.label} />}
      action={
        unpaid ? (
          <div className="flex flex-wrap items-center gap-2">
            <AdminAction
              action={validateOrderManuallyAction}
              hidden={{ orderId: order.id }}
              label="Valider"
              variant="primary"
              size="sm"
              confirm={{
                title: `Valider le paiement de ${order.clientName} ?`,
                description:
                  "À utiliser quand l'argent est bien arrivé (Mobile Money direct, espèces, WhatsApp). Le client reçoit son accès et un email de confirmation.",
                confirmLabel: "Valider le paiement",
              }}
            />
            {order.whatsappUrl ? (
              <a
                href={order.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-success-bg text-success-text inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-[0.8125rem] font-medium hover:brightness-95"
              >
                <IconWhatsapp size={16} />
                Relancer
              </a>
            ) : null}
          </div>
        ) : undefined
      }
    />
  );
}

/** Ligne de classement : libellé, valeur, barre proportionnelle. */
function RankedBars({
  items,
}: {
  items: { label: string; value: string; sub?: string; width: number }[];
}) {
  return (
    <ol className="space-y-4">
      {items.map((item, index) => (
        <li key={`${index}-${item.label}`}>
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-ink min-w-0 truncate text-sm font-medium">
              <span className="text-ink-faint tabular mr-2 text-xs">
                {index + 1}
              </span>
              {item.label}
            </p>
            <p className="text-ink tabular shrink-0 text-sm font-semibold">
              {item.value}
            </p>
          </div>
          <div
            className="bg-brand-50 mt-1.5 h-2 overflow-hidden rounded-full"
            aria-hidden
          >
            <div
              className="bg-brand h-full rounded-full"
              style={{ width: `${item.width}%` }}
            />
          </div>
          {item.sub ? (
            <p className="text-ink-faint mt-1 text-xs">{item.sub}</p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

const CHANNEL_LABELS = { BOUTIQUE: "Boutique en ligne", WHATSAPP: "WhatsApp" };

/**
 * Tableau de bord (structure du tableau de bord SasPay) : en-tête et actions
 * rapides, « À faire maintenant », grande carte de ventes à gauche, listes
 * « récentes » à droite. Vue pure : tout vient de `data`.
 */
export function DashboardView({ data }: { data: DashboardViewData }) {
  const { revenue, orders, todo } = data;

  const todoTiles = [
    {
      label: "Clés à préparer",
      count: todo.toPrepare,
      href: "/admin/commandes?statut=PAYE&livraison=A_PREPARER",
      icon: <IconCle />,
    },
    {
      label: "Clés en livraison",
      count: todo.enRoute,
      href: "/admin/commandes?statut=PAYE&livraison=EN_LIVRAISON",
      icon: <IconLivraison />,
    },
    {
      label: "Commandes WhatsApp à confirmer",
      count: todo.pendingWhatsapp,
      href: "/admin/commandes?statut=EN_ATTENTE&canal=WHATSAPP",
      icon: <IconWhatsapp />,
    },
    {
      label: "Devis à traiter",
      count: todo.quotes,
      href: "/admin/devis",
      icon: <IconDevis />,
    },
    {
      label: "Messages non traités",
      count: todo.messages,
      href: "/admin/messages",
      icon: <IconMessage />,
    },
  ].filter((tile) => tile.count > 0);

  const productBars = barWidths(data.topProducts.map((item) => item.total));
  const countryShares = sharesOf(data.countries.map((item) => item.count));
  const channelShares = sharesOf(data.channels.map((item) => item.count));

  return (
    <>
      <AdminHeader
        title="Tableau de bord"
        subtitle="Vue d'ensemble de Référence Informatique"
        actions={
          <>
            <ActionButton
              href="/admin/commandes?statut=EN_ATTENTE"
              variant="secondary"
              icon={<IconHorloge />}
            >
              Paiements en attente
            </ActionButton>
            <ActionButton
              href="/admin/produits/nouveau"
              variant="secondary"
              icon={<IconPack />}
            >
              Ajouter un produit
            </ActionButton>
            <ActionButton
              href="/admin/commandes/nouvelle"
              variant="primary"
              icon={<IconPlus />}
            >
              Nouvelle commande
            </ActionButton>
          </>
        }
      />

      <div className="space-y-6">
        <AbsenceBanner team={data.team ?? []} today={dayOf(new Date())} />

        {todoTiles.length === 0 ? (
          <div className="border-line bg-paper shadow-card flex items-center gap-4 rounded-2xl border p-4 sm:p-5">
            <span
              className="bg-success-bg text-success-text flex size-11 shrink-0 items-center justify-center rounded-full"
              aria-hidden
            >
              <IconCoche size={22} />
            </span>
            <div>
              <p className="text-ink text-[0.9375rem] font-semibold">
                Tout est à jour
              </p>
              <p className="text-ink-soft text-[0.8125rem]">
                Aucune livraison, commande WhatsApp, devis ou message en
                attente.
              </p>
            </div>
          </div>
        ) : (
          <Panel
            title="À faire maintenant"
            subtitle="Ce qui attend une action de votre part."
          >
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              {todoTiles.map((tile) => (
                <StatTile
                  key={tile.label}
                  label={tile.label}
                  value={tile.count}
                  icon={tile.icon}
                  tone="alert"
                  href={tile.href}
                />
              ))}
            </div>
          </Panel>
        )}

        <SplitGrid>
          <Panel
            className="lg:col-start-1 lg:row-start-1"
            title="Ventes"
            subtitle="Commandes payées uniquement"
            viewAll={{
              href: "/admin/commandes?statut=PAYE",
              label: "Voir les ventes",
            }}
          >
            <div className="@container">
              <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
                <StatTile
                  label="Aujourd'hui"
                  value={<Money amount={revenue.today} />}
                  hint={`Hier : ${formatPrice(revenue.yesterday)}`}
                  tone="tint"
                />
                <StatTile
                  label="7 derniers jours"
                  value={<Money amount={revenue.week} />}
                  trend={
                    trendOf(
                      revenue.week,
                      revenue.weekPrev,
                      "vs 7 j précédents",
                    ) ?? undefined
                  }
                  tone="tint"
                />
                <StatTile
                  label="30 derniers jours"
                  value={<Money amount={revenue.month} />}
                  trend={
                    trendOf(
                      revenue.month,
                      revenue.monthPrev,
                      "vs 30 j précédents",
                    ) ?? undefined
                  }
                  tone="tint"
                />
                <StatTile
                  label="Depuis l'ouverture"
                  value={<Money amount={revenue.total} />}
                  hint={`${orders.paidTotal} commande${orders.paidTotal > 1 ? "s" : ""} payée${orders.paidTotal > 1 ? "s" : ""}`}
                  tone="tint"
                />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 @2xl:grid-cols-4">
                <StatTile
                  label="Commandes payées (30 j)"
                  value={orders.paid30}
                  hint={`${orders.pending} en attente · ${orders.cancelled30} annulée${orders.cancelled30 > 1 ? "s" : ""}`}
                  icon={<IconCommande />}
                  href="/admin/commandes?statut=PAYE"
                />
                <StatTile
                  label="Panier moyen"
                  value={
                    orders.paid30 > 0 ? (
                      <Money amount={data.averageBasket} />
                    ) : (
                      "—"
                    )
                  }
                  hint="sur 30 jours"
                />
                <StatTile
                  label="Conversion (30 j)"
                  value={orders.created30 > 0 ? `${data.conversion} %` : "—"}
                  hint="payées / créées"
                />
                <StatTile
                  label="Nouveaux clients (30 j)"
                  value={data.newCustomers}
                  icon={<IconGroupe />}
                  href="/admin/clients"
                />
              </div>

              <h3 className="text-ink mt-6 mb-2 text-sm font-semibold">
                Ventes sur 30 jours
              </h3>
              <RevenueChart data={data.chart} />
            </div>
          </Panel>

          <div className="min-w-0 space-y-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <Panel
              title="Commandes récentes"
              viewAll={{ href: "/admin/commandes", label: "Tout voir" }}
            >
              {data.latest.length === 0 ? (
                <EmptyState
                  icon={<IconCommande />}
                  title="Aucune commande pour l'instant"
                  description="Dès qu'un client commande, elle apparaît ici avec un bouton pour la valider."
                  action={
                    <ActionButton
                      href="/admin/commandes/nouvelle"
                      variant="primary"
                      icon={<IconPlus />}
                    >
                      Créer une commande
                    </ActionButton>
                  }
                />
              ) : (
                <ListRows label="Commandes récentes">
                  {data.latest.map((order) => (
                    <OrderRow key={order.id} order={order} />
                  ))}
                </ListRows>
              )}
            </Panel>

            <Panel
              title="Paiements en attente depuis plus d'une heure"
              subtitle="Paiement en ligne commencé, jamais terminé"
            >
              {data.pendingOver1h.length === 0 ? (
                <EmptyState
                  compact
                  icon={<IconCoche />}
                  title="Aucun paiement en attente prolongée"
                />
              ) : (
                <ListRows label="Paiements en attente">
                  {data.pendingOver1h.map((order) => (
                    <OrderRow key={order.id} order={order} />
                  ))}
                </ListRows>
              )}
            </Panel>

            {data.team && data.team.length > 0 ? (
              <Panel
                title="Équipe : activité des assistants"
                subtitle="Commandes manuelles et clients WhatsApp enregistrés"
                viewAll={{ href: "/admin/equipe", label: "Détail" }}
              >
                <ul className="divide-line divide-y">
                  {data.team.map((member) => (
                    <li
                      key={member.id}
                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="text-ink truncate text-sm font-semibold">
                          {member.name}
                        </p>
                        <p className="text-ink-faint text-xs">
                          Aujourd&apos;hui {member.today} · 7 jours{" "}
                          {member.last7Days} · 30 jours {member.last30Days}
                        </p>
                        <p className="text-ink-faint text-xs">
                          {member.paid} payée{member.paid > 1 ? "s" : ""},{" "}
                          {member.waiting} en attente de paiement
                        </p>
                        <p className="text-ink-faint text-xs">
                          Clients WhatsApp : {member.clients.active} fiche
                          {member.clients.active > 1 ? "s" : ""}{" "}
                          (aujourd&apos;hui {member.clients.today}) ·{" "}
                          {member.clients.emails} e-mail
                          {member.clients.emails > 1 ? "s" : ""} ·{" "}
                          {member.clients.receipts} reçu
                          {member.clients.receipts > 1 ? "s" : ""}
                        </p>
                        {member.commissionBalance !== null ? (
                          <p className="text-ink-faint text-xs">
                            Commission{" "}
                            {member.commissionBalance < 0
                              ? "(avance à déduire)"
                              : "à verser"}{" "}
                            :{" "}
                            <span className="text-ink font-medium">
                              {formatPrice(Math.abs(member.commissionBalance))}
                            </span>
                          </p>
                        ) : null}
                      </div>
                      <p
                        className="text-ink tabular text-[1.5rem] leading-none font-semibold"
                        aria-label={`${member.total} commandes créées au total`}
                      >
                        {member.total}
                      </p>
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null}
          </div>

          <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-2">
            <Panel
              title="Meilleurs produits"
              subtitle="30 derniers jours, par chiffre d'affaires"
            >
              {data.topProducts.length === 0 ? (
                <EmptyState
                  compact
                  icon={<IconPack />}
                  title="Pas encore de vente"
                  description="Les produits les plus vendus apparaissent ici dès la première commande payée."
                />
              ) : (
                <RankedBars
                  items={data.topProducts.map((product, index) => ({
                    label: product.name,
                    value: formatPrice(product.total),
                    sub: `${product.units} vendu${product.units > 1 ? "s" : ""}`,
                    width: productBars[index] ?? 0,
                  }))}
                />
              )}
            </Panel>

            <SplitGrid ratio="even">
              <Panel
                title="Pays des clients"
                subtitle="Commandes payées, 30 jours"
              >
                {data.countries.length === 0 ? (
                  <EmptyState
                    compact
                    icon={<IconGroupe />}
                    title="Pas encore de client"
                  />
                ) : (
                  <RankedBars
                    items={data.countries.map((country, index) => ({
                      label: country.name,
                      value: `${countryShares[index]} %`,
                      sub: `${country.count} commande${country.count > 1 ? "s" : ""}`,
                      width: countryShares[index] ?? 0,
                    }))}
                  />
                )}
              </Panel>
              <Panel
                title="Canaux de vente"
                subtitle="Commandes payées, 30 jours"
              >
                {data.channels.length === 0 ? (
                  <EmptyState
                    compact
                    icon={<IconWhatsapp />}
                    title="Pas encore de vente"
                  />
                ) : (
                  <RankedBars
                    items={data.channels.map((channel, index) => ({
                      label: CHANNEL_LABELS[channel.channel],
                      value: `${channelShares[index]} %`,
                      sub: `${channel.count} commande${channel.count > 1 ? "s" : ""} · ${formatPrice(channel.total)}`,
                      width: channelShares[index] ?? 0,
                    }))}
                  />
                )}
              </Panel>
            </SplitGrid>
          </div>
        </SplitGrid>
      </div>

      <p className="text-ink-faint mt-6 text-xs">
        Dernière notification SasPay valide :{" "}
        {data.lastWebhookAt
          ? `${timeAgo(data.lastWebhookAt)} (${formatShortDateTime(data.lastWebhookAt)})`
          : "aucune reçue pour l'instant"}
        .
      </p>
    </>
  );
}
