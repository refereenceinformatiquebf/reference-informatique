import "server-only";
import { prisma } from "@/lib/prisma/client";
import { CHASE_EVENT_TYPE } from "@/lib/assistant/rules";
import {
  lastActivity,
  summarizeDates,
  summarizeOrders,
  type ChaseActivity,
  type OrderActivity,
} from "./summary";

type Db = Pick<typeof prisma, "profile" | "order" | "orderEvent">;

export type TeamOrderRow = {
  id: string;
  ref: string;
  clientName: string;
  productName: string;
  amount: number;
  status: "EN_ATTENTE" | "PAYE" | "ECHOUE" | "ANNULE" | "REMBOURSE";
  createdAt: Date;
};

export type AssistantOverview = {
  id: string;
  name: string;
  email: string | null;
  joinedAt: Date;
  orders: OrderActivity;
  chases: ChaseActivity;
  lastActivity: Date | null;
  recent: TeamOrderRow[];
};

/**
 * Pour chaque assistant : ce qu'il a créé (commandes manuelles) et ses relances notées.
 * Les relances se retrouvent par l'e-mail de l'acteur dans l'historique de la commande.
 */
export async function getTeamOverview(
  now: Date = new Date(),
  db: Db = prisma,
): Promise<AssistantOverview[]> {
  const assistants = await db.profile.findMany({
    where: { role: "ASSISTANT" },
    select: { id: true, name: true, email: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  if (assistants.length === 0) return [];

  const ids = assistants.map((assistant) => assistant.id);
  const emails = assistants.flatMap((assistant) =>
    assistant.email ? [assistant.email] : [],
  );
  const [orders, chases] = await Promise.all([
    db.order.findMany({
      where: { createdById: { in: ids } },
      select: {
        id: true,
        createdById: true,
        createdAt: true,
        status: true,
        amount: true,
        product: { select: { name: true } },
        service: { select: { name: true } },
        profile: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 2000,
    }),
    emails.length > 0
      ? db.orderEvent.findMany({
          where: { type: CHASE_EVENT_TYPE, actorLabel: { in: emails } },
          select: { actorLabel: true, createdAt: true },
          take: 5000,
        })
      : Promise.resolve([]),
  ]);

  return assistants.map((assistant) => {
    const mine = orders.filter((order) => order.createdById === assistant.id);
    const chased = chases.filter(
      (event) => event.actorLabel === assistant.email,
    );
    const chaseDates = chased.map((event) => event.createdAt);
    return {
      id: assistant.id,
      name: assistant.name,
      email: assistant.email,
      joinedAt: assistant.createdAt,
      orders: summarizeOrders(mine, now),
      chases: summarizeDates(chaseDates, now),
      lastActivity: lastActivity(
        mine.map((order) => order.createdAt),
        chaseDates,
      ),
      recent: mine.slice(0, 15).map((order) => ({
        id: order.id,
        ref: order.id.slice(0, 8).toUpperCase(),
        clientName: order.profile.name,
        productName: order.product?.name ?? order.service?.name ?? "Commande",
        amount: order.amount,
        status: order.status,
        createdAt: order.createdAt,
      })),
    };
  });
}
