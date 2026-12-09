import "server-only";
import type { DashboardViewData } from "@/components/admin/dashboard-view";
import { toOrderLines } from "@/lib/admin/order-lines";
import { getDashboard } from "@/lib/admin/stats";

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
  };
}
