import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import {
  DashboardView,
  type DashboardViewData,
} from "@/components/admin/dashboard-view";
import type { OrderLine } from "@/components/admin/order-lines";
import { buildAdminAlerts, buildAdminNav } from "@/lib/admin/nav";

/**
 * Fixtures du tableau de bord : la vraie vue, de fausses données, sans connexion.
 * Exclue de la production.
 *
 *   /dev/admin-dashboard            données réalistes
 *   /dev/admin-dashboard?etat=vide  boutique neuve : aucune donnée
 *   /dev/admin-dashboard?etat=calme ventes, mais rien à traiter
 *   /dev/admin-dashboard?etat=extreme  très grands montants, noms très longs
 */
async function noopSignOut() {
  "use server";
}

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

function line(
  partial: Partial<OrderLine> & Pick<OrderLine, "id" | "clientName">,
  now: number,
  agoMs: number,
): OrderLine {
  return {
    productName: "Pack Windows 11 & Office 365 à vie",
    quantity: 1,
    amount: 4000,
    status: "PAYE",
    channel: "BOUTIQUE",
    createdAt: new Date(now - agoMs),
    paidAt: new Date(now - agoMs + 4 * MIN),
    manual: false,
    deliveryStatus: null,
    whatsappUrl: null,
    ...partial,
  };
}

function chartFrom(totals: number[], now: number) {
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  return totals.map((total, index) => ({
    date: new Date(today.getTime() - (totals.length - 1 - index) * DAY)
      .toISOString()
      .slice(0, 10),
    total,
    count: total > 0 ? Math.max(1, Math.round(total / 4000)) : 0,
  }));
}

function buildData(state: string): DashboardViewData {
  const now = Date.now();
  const wa = "https://wa.me/22670123456";

  if (state === "vide") {
    return {
      revenue: {
        today: 0,
        yesterday: 0,
        week: 0,
        weekPrev: 0,
        month: 0,
        monthPrev: 0,
        total: 0,
      },
      orders: {
        paid30: 0,
        created30: 0,
        pending: 0,
        cancelled30: 0,
        paidTotal: 0,
      },
      averageBasket: 0,
      conversion: 0,
      newCustomers: 0,
      todo: {
        toPrepare: 0,
        enRoute: 0,
        pendingWhatsapp: 0,
        quotes: 0,
        messages: 0,
      },
      chart: chartFrom(
        Array.from({ length: 30 }, () => 0),
        now,
      ),
      latest: [],
      pendingOver1h: [],
      channels: [],
      topProducts: [],
      countries: [],
      lastWebhookAt: null,
    };
  }

  const extreme = state === "extreme";
  const base: DashboardViewData = {
    revenue: extreme
      ? {
          today: 123_456_789,
          yesterday: 98_765_432,
          week: 987_654_321,
          weekPrev: 500_000_000,
          month: 2_345_678_901,
          monthPrev: 2_345_000_000,
          total: 12_345_678_901,
        }
      : {
          today: 12_500,
          yesterday: 8_000,
          week: 84_000,
          weekPrev: 71_000,
          month: 312_500,
          monthPrev: 340_000,
          total: 1_845_000,
        },
    orders: {
      paid30: 74,
      created30: 131,
      pending: 9,
      cancelled30: 6,
      paidTotal: 412,
    },
    averageBasket: 4_223,
    conversion: 56,
    newCustomers: 38,
    todo: {
      toPrepare: 3,
      enRoute: 1,
      pendingWhatsapp: 5,
      quotes: 2,
      messages: 1,
    },
    chart: chartFrom(
      [
        0, 4000, 8000, 0, 12000, 4000, 4000, 16000, 8000, 4000, 0, 4000, 20000,
        12000, 8000, 4000, 4000, 0, 8000, 12000, 16000, 4000, 8000, 24000,
        12000, 8000, 4000, 12500, 0, 12500,
      ],
      now,
    ),
    latest: [
      line({ id: "1", clientName: "Awa Traoré" }, now, 12 * MIN),
      line(
        {
          id: "2",
          clientName: "Ibrahim Ouédraogo",
          productName: "Pack Office 2024 Mac à vie",
          amount: 5000,
          status: "EN_ATTENTE",
          paidAt: null,
          whatsappUrl: wa,
        },
        now,
        2 * HOUR,
      ),
      line(
        {
          id: "3",
          clientName: extreme
            ? "Un nom de client vraiment extraordinairement long qui doit être tronqué proprement sans casser la ligne"
            : "Salif Compaoré",
          productName: extreme
            ? "Un nom de produit également très long pour vérifier la troncature dans la liste"
            : "Sage 100 Complet",
          amount: extreme ? 123_456_789 : 10000,
          status: "PAYE",
          channel: "WHATSAPP",
          manual: true,
        },
        now,
        5 * HOUR,
      ),
      line(
        {
          id: "4",
          clientName: "Mariam Sawadogo",
          amount: 4000,
          status: "ECHOUE",
          paidAt: null,
          whatsappUrl: wa,
        },
        now,
        9 * HOUR,
      ),
      line(
        {
          id: "5",
          clientName: "Boureima Zongo",
          productName: "Formation Technicien PC",
          amount: 15000,
          status: "REMBOURSE",
        },
        now,
        26 * HOUR,
      ),
      line(
        { id: "6", clientName: "Fatoumata Diallo", amount: 4000 },
        now,
        30 * HOUR,
      ),
    ],
    pendingOver1h: [
      line(
        {
          id: "7",
          clientName: "Adama Kaboré",
          amount: 4000,
          status: "EN_ATTENTE",
          paidAt: null,
          whatsappUrl: wa,
        },
        now,
        3 * HOUR,
      ),
      line(
        {
          id: "8",
          clientName: "Rasmata Ilboudo",
          productName: "Pack Office 2024 Mac à vie",
          amount: 5000,
          status: "EN_ATTENTE",
          paidAt: null,
        },
        now,
        7 * HOUR,
      ),
    ],
    channels: [
      { channel: "BOUTIQUE", count: 58, total: 236_000 },
      { channel: "WHATSAPP", count: 16, total: 76_500 },
    ],
    topProducts: [
      { name: "Pack Windows 11 & Office 365 à vie", units: 41, total: 164_000 },
      { name: "Pack Office 2024 Mac à vie", units: 14, total: 70_000 },
      { name: "Sage 100 Complet", units: 5, total: 50_000 },
      { name: "Formation Technicien PC", units: 3, total: 28_500 },
    ],
    countries: [
      { name: "Burkina Faso", count: 52 },
      { name: "Côte d'Ivoire", count: 11 },
      { name: "Mali", count: 6 },
      { name: "Niger", count: 3 },
      { name: "Non précisé", count: 2 },
    ],
    lastWebhookAt: new Date(now - 47 * MIN),
    team: [
      {
        id: "t1",
        name: "Issa Sawadogo",
        today: 2,
        last7Days: 9,
        last30Days: 31,
        total: 58,
        paid: 44,
        waiting: 14,
        commissionBalance: 12680,
        clients: {
          active: 27,
          today: 3,
          last7Days: 11,
          amount: 98000,
          emails: 14,
          receipts: 9,
        },
      },
      {
        id: "t2",
        name: "Aminata Kaboré",
        today: 0,
        last7Days: 3,
        last30Days: 12,
        total: 12,
        paid: 9,
        waiting: 3,
        commissionBalance: null,
        clients: {
          active: 1,
          today: 0,
          last7Days: 1,
          amount: 4000,
          emails: 0,
          receipts: 0,
        },
      },
    ],
  };

  if (state === "calme") {
    return {
      ...base,
      todo: {
        toPrepare: 0,
        enRoute: 0,
        pendingWhatsapp: 0,
        quotes: 0,
        messages: 0,
      },
      pendingOver1h: [],
    };
  }
  return base;
}

export default async function AdminDashboardFixturePage({
  searchParams,
}: PageProps<"/dev/admin-dashboard">) {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  const params = await searchParams;
  const raw = Array.isArray(params.etat) ? params.etat[0] : params.etat;
  const state = raw ?? "plein";
  const data = buildData(state);
  const counts = {
    quotes: data.todo.quotes,
    messages: data.todo.messages,
    deliveries: data.todo.toPrepare + data.todo.enRoute,
    toPrepare: data.todo.toPrepare,
    enRoute: data.todo.enRoute,
    whatsapp: data.todo.pendingWhatsapp,
  };

  return (
    <AdminShell
      groups={buildAdminNav(counts)}
      alerts={buildAdminAlerts(counts)}
      mode="live"
      activePath="/admin"
      admin={{ name: "Aïssata Ouédraogo", email: "aissata@exemple.com" }}
      signOutAction={noopSignOut}
    >
      <DashboardView data={data} />
    </AdminShell>
  );
}
