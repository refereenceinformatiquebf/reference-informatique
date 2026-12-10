import "server-only";
import { prisma } from "@/lib/prisma/client";
import { CHASE_EVENT_TYPE } from "@/lib/assistant/rules";
import {
  summarizeClients,
  type ClientSummary,
  type ClientView,
} from "@/lib/whatsapp-clients/rules";
import { toView } from "@/lib/whatsapp-clients/server";
import { loadCommission } from "@/lib/assistant/commission-server";
import { listAbsencesSafe } from "@/lib/availability/server";
import type { Absence } from "@/lib/availability/rules";
import {
  lastActivity,
  summarizeDates,
  summarizeOrders,
  type ChaseActivity,
  type OrderActivity,
} from "./summary";

type Db = Pick<
  typeof prisma,
  | "profile"
  | "order"
  | "orderEvent"
  | "whatsappClient"
  | "commissionRate"
  | "commissionPayout"
  | "adminAuditLog"
  | "assistantAbsence"
>;

/** Commission d'un assistant, vue par le propriétaire dans l'écran Équipe : de quoi savoir ce qu'il reste à verser. */
export type TeamCommission = {
  rateBp: number;
  earned: number;
  paid: number;
  /** Reste à verser (négatif : avance déjà versée). */
  balance: number;
};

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
  /** Clients WhatsApp enregistrés par cet assistant (vide si la base n'est pas encore créée). */
  clients: { summary: ClientSummary; recent: ClientView[] };
  /** null si la commission est indisponible (tables pas encore créées). */
  commission: TeamCommission | null;
  /** Les absences déclarées par cet assistant. */
  absences?: Absence[];
};

/** Commission d'un assistant. Lecture TOLÉRANTE : l'écran Équipe ne doit jamais dépendre d'elle. */
async function loadTeamCommission(
  db: Db,
  assistantId: string,
  now: Date,
): Promise<TeamCommission | null> {
  try {
    const data = await loadCommission(assistantId, now, db);
    return {
      rateBp: data.currentRateBp,
      earned: data.statement.totals.commission,
      paid: data.statement.totals.paid,
      balance: data.statement.totals.balance,
    };
  } catch (error) {
    console.error(
      "[team] commission indisponible :",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

/**
 * Fiches « Clients WhatsApp » des assistants. Lecture TOLÉRANTE : si la table n'existe pas encore
 * (code déployé avant la migration), l'écran Équipe et le tableau de bord fonctionnent comme avant.
 */
async function loadClients(db: Db, ids: string[]): Promise<ClientView[]> {
  try {
    const rows = await db.whatsappClient.findMany({
      where: { createdById: { in: ids } },
      orderBy: { createdAt: "desc" },
      take: 5000,
    });
    return rows.map(toView);
  } catch (error) {
    console.error(
      "[team] clients WhatsApp indisponibles :",
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}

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
  const [clients, orders, chases] = await Promise.all([
    loadClients(db, ids),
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

  const commissions = await Promise.all(
    assistants.map((assistant) => loadTeamCommission(db, assistant.id, now)),
  );
  const absences = await listAbsencesSafe(ids, db);

  return assistants.map((assistant, index) => {
    const mine = orders.filter((order) => order.createdById === assistant.id);
    const chased = chases.filter(
      (event) => event.actorLabel === assistant.email,
    );
    const chaseDates = chased.map((event) => event.createdAt);
    const myClients = clients.filter(
      (client) => client.createdById === assistant.id,
    );
    return {
      id: assistant.id,
      name: assistant.name,
      email: assistant.email,
      joinedAt: assistant.createdAt,
      orders: summarizeOrders(mine, now),
      chases: summarizeDates(chaseDates, now),
      lastActivity: lastActivity(
        [
          ...mine.map((order) => order.createdAt),
          ...myClients.map((client) => client.createdAt),
        ],
        chaseDates,
      ),
      clients: {
        summary: summarizeClients(myClients, now),
        recent: myClients.slice(0, 5),
      },
      commission: commissions[index] ?? null,
      absences: absences.filter((a) => a.assistantId === assistant.id),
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
