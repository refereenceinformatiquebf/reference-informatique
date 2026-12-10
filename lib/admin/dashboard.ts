import "server-only";
import type { DashboardViewData } from "@/components/admin/dashboard-view";
import { toOrderLines } from "@/lib/admin/order-lines";
import { getDashboard } from "@/lib/admin/stats";
import { getTeamOverview } from "@/lib/team/queries";

/** Données réelles du tableau de bord, au format de la vue (components/admin/dashboard-view.tsx). */
export async function getDashboardView(): Promise<DashboardViewData> {
  const d = await getDashboard();
  const [latest, pendingOver1h] = await Promise.all([
    toOrderLines(d.latestOrders),
    toOrderLines(d.pendingOver1h),
  ]);
  return {
    revenue: d.revenue,
    orders: d.orders,
    averageBasket: d.averageBasket,
    conversion: d.conversion,
    newCustomers: d.newCustomers,
    todo: {
      toPrepare: d.delivery.toPrepare,
      enRoute: d.delivery.enRoute,
      pendingWhatsapp: d.pendingWhatsapp,
      quotes: d.quotesToHandle,
      messages: d.messagesToHandle,
    },
    chart: d.chart,
    latest,
    pendingOver1h,
    channels: d.channels,
    topProducts: d.topProducts,
    countries: d.countries,
    lastWebhookAt: d.lastWebhook?.receivedAt ?? null,
    team: (await getTeamOverview().catch(() => [])).map((member) => ({
      id: member.id,
      name: member.name,
      absences: member.absences,
      today: member.orders.today,
      last7Days: member.orders.last7Days,
      last30Days: member.orders.last30Days,
      total: member.orders.total,
      paid: member.orders.paid,
      waiting: member.orders.waiting,
      commissionBalance:
        member.commission && member.commission.rateBp > 0
          ? member.commission.balance
          : null,
      clients: {
        active: member.clients.summary.active,
        today: member.clients.summary.today,
        last7Days: member.clients.summary.last7Days,
        amount: member.clients.summary.declaredAmount,
        emails: member.clients.summary.emailsSent,
        receipts: member.clients.summary.receipts,
      },
    })),
  };
}
