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
import type { ClientView } from "@/lib/whatsapp-clients/rules";
import { toView } from "@/lib/whatsapp-clients/server";

type Db = Pick<typeof prisma, "order" | "orderEvent" | "whatsappClient">;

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
  const { prevFrom } = windowFor(days, now);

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
