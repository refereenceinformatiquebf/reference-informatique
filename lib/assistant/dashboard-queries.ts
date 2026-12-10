import "server-only";
import { prisma } from "@/lib/prisma/client";
import { actorLabel } from "@/lib/admin/audit";
import { CHASE_EVENT_TYPE } from "./rules";
import {
  buildAssistantDashboard,
  windowFor,
  type AssistantDashboard,
} from "./dashboard";
import { listFollowUps, type AssistantOrderRow } from "./queries";
import { commissionBetween } from "./commission";
import { loadCommission } from "./commission-server";
import type { ClientView } from "@/lib/whatsapp-clients/rules";
import { toView } from "@/lib/whatsapp-clients/server";

type Db = Pick<
  typeof prisma,
  | "order"
  | "orderEvent"
  | "whatsappClient"
  | "commissionRate"
  | "commissionPayout"
  | "profile"
  | "adminAuditLog"
>;

/** Commission vue depuis le tableau de bord : de quoi afficher trois tuiles, rien de plus. */
export type DashboardCommission = {
  rateBp: number;
  /** Commission des lignes de la période choisie. */
  period: number;
  /** Commission de la période précédente de même durée. */
  previous: number;
  /** Reste à verser (négatif : avance déjà versée). */
  balance: number;
  /** Commission des commandes en attente de paiement. */
  upcoming: number;
};

/** Une vente récente (commande manuelle payée) : de quoi la reconnaître, rien de plus. */
export type RecentSale = {
  id: string;
  ref: string;
  clientName: string;
  productName: string;
  amount: number;
  paidAt: Date;
};

export type AssistantDashboardData = {
  dashboard: AssistantDashboard;
  /** Les commandes à relancer en premier (jamais relancées d'abord). */
  topFollowUps: AssistantOrderRow[];
  recentClients: ClientView[];
  recentSales: RecentSale[];
  /** null si le taux n'est pas défini ou si la commission est indisponible (tables pas encore créées). */
  commission: DashboardCommission | null;
};

/**
 * Tout le tableau de bord d'UN assistant. Chaque requête est filtrée par auteur (`createdById`)
 * ou par acteur des relances (son adresse), DANS la requête : un assistant ne reçoit jamais les
 * ventes d'un autre ni celles de la boutique. La liste « à relancer » est celle qu'il voit déjà.
 */
export async function loadAssistantDashboard(
  assistant: { id: string; email?: string | null; name?: string | null },
  days: number,
  now: Date = new Date(),
  db: Db = prisma,
): Promise<AssistantDashboardData> {
  const label = actorLabel({
    id: assistant.id,
    email: assistant.email,
    name: assistant.name,
  });

  const { from, end, prevFrom } = windowFor(days, now);
  const [orders, clientRows, chaseRows, followUps, recent] = await Promise.all([
    db.order.findMany({
      where: { createdById: assistant.id },
      select: { amount: true, status: true, createdAt: true, paidAt: true },
      take: 5000,
    }),
    db.whatsappClient.findMany({
      where: { createdById: assistant.id },
      orderBy: { createdAt: "desc" },
      take: 5000,
    }),
    db.orderEvent.findMany({
      where: {
        type: CHASE_EVENT_TYPE,
        actorLabel: label,
        createdAt: { gte: prevFrom },
      },
      select: { orderId: true, createdAt: true },
      take: 5000,
    }),
    listFollowUps(now, db),
    db.order.findMany({
      where: { createdById: assistant.id, status: "PAYE" },
      orderBy: { paidAt: "desc" },
      take: 5,
      select: {
        id: true,
        amount: true,
        paidAt: true,
        createdAt: true,
        product: { select: { name: true } },
        service: { select: { name: true } },
        profile: { select: { name: true } },
      },
    }),
  ]);

  const chasedIds = [...new Set(chaseRows.map((row) => row.orderId))];
  const chasedOrders =
    chasedIds.length > 0
      ? await db.order.findMany({
          where: { id: { in: chasedIds } },
          select: { id: true, amount: true, status: true, paidAt: true },
        })
      : [];

  const clients = clientRows.map(toView);
  const day = (date: Date) => date.toISOString().slice(0, 10);
  // Lecture TOLÉRANTE : la commission ne doit jamais empêcher le tableau de bord de s'afficher.
  let commission: DashboardCommission | null = null;
  try {
    const data = await loadCommission(assistant.id, now, db);
    if (data.currentRateBp > 0) {
      commission = {
        rateBp: data.currentRateBp,
        period: commissionBetween(data.lines, day(from), day(end)),
        previous: commissionBetween(data.lines, day(prevFrom), day(from)),
        balance: data.statement.totals.balance,
        upcoming: data.upcoming.commission,
      };
    }
  } catch (error) {
    console.error(
      "[dashboard] commission indisponible :",
      error instanceof Error ? error.message : error,
    );
  }
  return {
    dashboard: buildAssistantDashboard({
      now,
      days,
      orders,
      clients,
      chases: chaseRows.map((row) => ({
        orderId: row.orderId,
        at: row.createdAt,
      })),
      chasedOrders,
      followUps: followUps.map((row) => ({
        lastChaseAt: row.lastChase?.at ?? null,
      })),
    }),
    commission,
    topFollowUps: followUps.slice(0, 3),
    recentClients: clients.filter((client) => !client.archivedAt).slice(0, 4),
    recentSales: recent.map((order) => ({
      id: order.id,
      ref: order.id.slice(0, 8).toUpperCase(),
      clientName: order.profile.name,
      productName: order.product?.name ?? order.service?.name ?? "Commande",
      amount: order.amount,
      paidAt: order.paidAt ?? order.createdAt,
    })),
  };
}
