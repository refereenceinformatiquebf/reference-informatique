import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { AssistantDashboardView } from "@/components/assistant/dashboard-view";
import { buildAssistantAlerts, buildAssistantNav } from "@/lib/assistant/nav";
import {
  buildAssistantDashboard,
  parsePeriod,
} from "@/lib/assistant/dashboard";
import type { AssistantDashboardData } from "@/lib/assistant/dashboard-queries";
import type { AssistantOrderRow } from "@/lib/assistant/queries";
import type { ClientView } from "@/lib/whatsapp-clients/rules";

/**
 * Fixtures du tableau de bord de l'assistant : fausses données, sans connexion. Exclue de la production.
 *
 *   /dev/assistant-dashboard                 assistant, 30 jours
 *   ?periode=1 | 7 | 90                      autre période
 *   ?vue=vide                                rien du tout (nouvel assistant)
 *   ?espace=proprietaire                     vue du propriétaire (lecture seule)
 */
async function noopSignOut() {
  "use server";
}

const NOW = new Date("2026-12-10T15:00:00Z");
const day = (d: number, h = 10) => new Date(Date.UTC(2026, 11, 10 - d, h));

const FOLLOW_UPS: AssistantOrderRow[] = [
  {
    id: "3f9a1c7b-1111-4222-8333-444455556666",
    ref: "3F9A1C7B",
    clientName: "Awa Ouédraogo",
    phone: "+226 70 12 34 56",
    productName: "Pack Activation Windows 10/11 + Office 365",
    quantity: 1,
    amount: 4000,
    status: "EN_ATTENTE",
    createdAt: day(0, 11),
    createdById: null,
    whatsappUrl: "https://wa.me/22670123456?text=Bonjour",
    lastChase: null,
    canEmailReminder: true,
  },
  {
    id: "7a2b9c1d-2222-4333-8444-555566667777",
    ref: "7A2B9C1D",
    clientName: "Mamadou Traoré",
    phone: "+223 76 00 11 22",
    productName: "Pack de Formations Complètes",
    quantity: 1,
    amount: 9900,
    status: "ECHOUE",
    createdAt: day(2),
    createdById: null,
    whatsappUrl: "https://wa.me/22376001122?text=Bonjour",
    lastChase: { at: day(0, 8), by: "alex@exemple.com" },
    canEmailReminder: false,
  },
];

const client = (over: Partial<ClientView>): ClientView => ({
  id: "b1c2d3e4-4444-4555-8666-777788889999",
  firstName: "Fatou",
  lastName: "Diallo",
  phone: "+221 770011223",
  email: "fatou@exemple.com",
  serviceName: "Activation de Windows 11",
  amountPaid: 4000,
  servedOn: day(1),
  notes: null,
  createdById: "a1",
  createdByLabel: "alex@exemple.com",
  emailSentAt: null,
  emailSendCount: 0,
  receiptNumber: null,
  receiptIssuedAt: null,
  receiptEmailedAt: null,
  receiptEmailCount: 0,
  archivedAt: null,
  archiveReason: null,
  createdAt: day(1),
  ...over,
});

const CLIENTS: ClientView[] = [
  client({
    id: "c1000000-0000-4000-8000-000000000001",
    servedOn: day(0),
    createdAt: day(0, 9),
    receiptNumber: "REC-2026-000123",
  }),
  client({
    id: "c1000000-0000-4000-8000-000000000002",
    firstName: "Jean-Marc",
    lastName: "N'Tcha",
    serviceName: "Activation de Windows + Office",
    amountPaid: 9000,
    servedOn: day(2),
    createdAt: day(2),
  }),
  client({
    id: "c1000000-0000-4000-8000-000000000003",
    firstName: "Aminata",
    lastName: "Sawadogo",
    amountPaid: 4000,
    servedOn: day(6),
    createdAt: day(6),
    email: null,
  }),
  client({
    id: "c1000000-0000-4000-8000-000000000004",
    firstName: "Issa",
    lastName: "Compaoré",
    amountPaid: 3500,
    servedOn: day(15),
    createdAt: day(15),
  }),
  client({
    id: "c1000000-0000-4000-8000-000000000005",
    firstName: "Rasmata",
    lastName: "Zongo",
    amountPaid: 6000,
    servedOn: day(34),
    createdAt: day(34),
  }),
];

const ORDERS = [
  {
    amount: 4000,
    status: "PAYE" as const,
    createdAt: day(0, 8),
    paidAt: day(0, 9),
  },
  {
    amount: 9900,
    status: "PAYE" as const,
    createdAt: day(3),
    paidAt: day(3, 12),
  },
  { amount: 4000, status: "PAYE" as const, createdAt: day(9), paidAt: day(8) },
  {
    amount: 5000,
    status: "PAYE" as const,
    createdAt: day(20),
    paidAt: day(19),
  },
  {
    amount: 9900,
    status: "PAYE" as const,
    createdAt: day(33),
    paidAt: day(32),
  },
  {
    amount: 4000,
    status: "EN_ATTENTE" as const,
    createdAt: day(1),
    paidAt: null,
  },
  { amount: 5000, status: "ECHOUE" as const, createdAt: day(4), paidAt: null },
];

export default async function AssistantDashboardFixturePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;
  const one = (v: string | string[] | undefined) =>
    Array.isArray(v) ? v[0] : v;
  const empty = one(params.vue) === "vide";
  const owner = one(params.espace) === "proprietaire";
  const period = parsePeriod(params.periode);

  const dashboard = buildAssistantDashboard({
    now: NOW,
    days: period.days,
    orders: empty ? [] : ORDERS,
    clients: empty ? [] : CLIENTS,
    chases: empty
      ? []
      : [
          { orderId: "o1", at: day(0, 8) },
          { orderId: "o2", at: day(3, 9) },
          { orderId: "o3", at: day(9, 9) },
          { orderId: "o4", at: day(1, 9) },
        ],
    chasedOrders: empty
      ? []
      : [
          { id: "o1", amount: 4000, status: "EN_ATTENTE", paidAt: null },
          { id: "o2", amount: 9900, status: "PAYE", paidAt: day(3, 12) },
          { id: "o3", amount: 4000, status: "PAYE", paidAt: day(8) },
          { id: "o4", amount: 5000, status: "ECHOUE", paidAt: null },
        ],
    followUps: empty
      ? []
      : FOLLOW_UPS.map((row) => ({ lastChaseAt: row.lastChase?.at ?? null })),
  });

  const data: AssistantDashboardData = {
    dashboard,
    topFollowUps: empty ? [] : FOLLOW_UPS,
    recentClients: empty ? [] : CLIENTS.slice(0, 4),
    commission: empty
      ? null
      : {
          rateBp: 4000,
          period: 17360,
          previous: 6400,
          balance: 11360,
          upcoming: 3600,
        },
    recentSales: empty
      ? []
      : [
          {
            id: "s1",
            ref: "A1B2C3D4",
            clientName: "Awa Ouédraogo",
            productName: "Pack Activation Windows 10/11 + Office 365",
            amount: 4000,
            paidAt: day(0, 9),
          },
          {
            id: "s2",
            ref: "E5F6A7B8",
            clientName: "Mamadou Traoré",
            productName: "Pack de Formations Complètes",
            amount: 9900,
            paidAt: day(3, 12),
          },
        ],
  };

  return (
    <AdminShell
      space="assistant"
      groups={buildAssistantNav(empty ? 0 : FOLLOW_UPS.length)}
      alerts={buildAssistantAlerts(empty ? 0 : FOLLOW_UPS.length)}
      mode="absent"
      activePath="/assistant"
      admin={{ name: "Alex Kaboré", email: "alex@exemple.com" }}
      signOutAction={noopSignOut}
    >
      <AssistantDashboardView
        data={data}
        period={period}
        basePath="/dev/assistant-dashboard"
        mode={owner ? "owner" : "assistant"}
        title={owner ? "Alex Kaboré" : "Bonjour Alex"}
        subtitle={owner ? "alex@exemple.com" : "Votre tableau de bord"}
        back={owner ? { href: "#", label: "Équipe" } : undefined}
        links={{
          followUps: owner ? undefined : "#relances",
          newClient: owner ? undefined : "#client",
          newOrder: owner ? undefined : "#commande",
          clientBase: "#fiche",
          clientList: "#clients",
          orderList: owner ? undefined : "#commandes",
          commission: "#commission",
        }}
        now={NOW}
      />
    </AdminShell>
  );
}
