import type { Metadata } from "next";
import { AdminHeader, Kpi, Panel, RowLink } from "@/components/admin/ui";
import { OrderLines } from "@/components/admin/order-lines";
import { RevenueChart } from "@/components/admin/revenue-chart";
import { toOrderLines } from "@/lib/admin/order-lines";
import { getDashboard } from "@/lib/admin/stats";
import { formatDateTime, formatPrice, timeAgo } from "@/lib/format";

export const metadata: Metadata = { title: "Tableau de bord" };
export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const d = await getDashboard();
  const [latestLines, pendingLines] = await Promise.all([
    toOrderLines(d.latestOrders),
    toOrderLines(d.pendingOver1h),
  ]);
  const todo =
    d.delivery.toPrepare +
    d.delivery.enRoute +
    d.quotesToHandle +
    d.messagesToHandle +
    d.pendingWhatsapp;

  return (
    <>
      <AdminHeader
        title="Tableau de bord"
        subtitle="Ventes confirmées uniquement (commandes payées)."
      />

      <Panel title="À faire maintenant" className="mb-6">
        {todo === 0 ? (
          <p className="text-ink-soft text-sm">
            Rien en attente : tout est traité.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Kpi
              label="Clés à préparer"
              value={d.delivery.toPrepare}
              tone={d.delivery.toPrepare > 0 ? "warning" : "default"}
              href="/admin/commandes?livraison=A_PREPARER"
            />
            <Kpi
              label="Clés en livraison"
              value={d.delivery.enRoute}
              href="/admin/commandes?livraison=EN_LIVRAISON"
            />
            <Kpi
              label="Commandes WhatsApp à confirmer"
              value={d.pendingWhatsapp}
              tone={d.pendingWhatsapp > 0 ? "warning" : "default"}
              href="/admin/commandes?statut=EN_ATTENTE&canal=WHATSAPP"
            />
            <Kpi
              label="Devis à traiter"
              value={d.quotesToHandle}
              tone={d.quotesToHandle > 0 ? "warning" : "default"}
              href="/admin/devis"
            />
            <Kpi
              label="Messages non traités"
              value={d.messagesToHandle}
              tone={d.messagesToHandle > 0 ? "warning" : "default"}
              href="/admin/messages"
            />
          </div>
        )}
      </Panel>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Ventes aujourd'hui" value={formatPrice(d.revenue.today)} />
        <Kpi label="7 derniers jours" value={formatPrice(d.revenue.week)} />
        <Kpi label="30 derniers jours" value={formatPrice(d.revenue.month)} />
        <Kpi
          label="Total depuis l'ouverture"
          value={formatPrice(d.revenue.total)}
        />
        <Kpi
          label="Commandes payées (30 j)"
          value={d.orders.paid30}
          hint={`${d.orders.pending} en attente · ${d.orders.cancelled30} annulée(s)`}
          href="/admin/commandes?statut=PAYE"
        />
        <Kpi
          label="Panier moyen"
          value={d.orders.paid30 > 0 ? formatPrice(d.averageBasket) : "—"}
        />
        <Kpi
          label="Conversion (30 j)"
          value={d.orders.created30 > 0 ? `${d.conversion} %` : "—"}
          hint="Commandes payées / commandes créées"
        />
        <Kpi
          label="Nouveaux clients (30 j)"
          value={d.newCustomers}
          href="/admin/clients"
        />
      </div>

      <Panel title="Ventes sur 30 jours" className="mt-6">
        <RevenueChart data={d.chart} />
      </Panel>

      <div className="mt-6 space-y-6">
        <Panel
          title="Dernières commandes"
          actions={<RowLink href="/admin/commandes">Tout voir</RowLink>}
        >
          <OrderLines
            rows={latestLines}
            compact
            empty="Aucune commande pour le moment."
          />
        </Panel>

        <Panel title="Paiements en ligne en attente depuis plus d'une heure">
          <OrderLines
            rows={pendingLines}
            compact
            empty="Aucun paiement en attente prolongée."
          />
        </Panel>
      </div>

      <p className="text-ink-faint mt-6 text-xs">
        Dernière notification SasPay valide :{" "}
        {d.lastWebhook
          ? `${timeAgo(d.lastWebhook.receivedAt)} (${formatDateTime(d.lastWebhook.receivedAt)})`
          : "aucune reçue pour l'instant"}
        .
      </p>
    </>
  );
}
