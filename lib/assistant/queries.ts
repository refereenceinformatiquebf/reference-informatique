import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma/client";
import { getAllProducts } from "@/lib/catalog/live";
import { reminderMessageForOrder } from "@/lib/checkout/reminder-message";
import { displayPhone } from "@/lib/phone";
import { whatsappLinkTo } from "@/lib/site";
import {
  CHASE_EVENT_TYPE,
  FOLLOW_UP_STATUSES,
  followUpWindow,
  sortFollowUps,
  type ChaseInfo,
} from "./rules";

type Db = Pick<typeof prisma, "order">;

/**
 * Ce que l'assistant voit d'une commande : de quoi joindre le client et suivre la
 * relance. JAMAIS d'adresse e-mail à l'écran, ni de jeton, ni de statistique, ni de montant
 * total des ventes.
 */
export type AssistantOrderRow = {
  id: string;
  ref: string;
  clientName: string;
  /** Téléphone lisible, ou null (le client n'en a pas donné). */
  phone: string | null;
  productName: string;
  quantity: number;
  amount: number;
  status: "EN_ATTENTE" | "PAYE" | "ECHOUE" | "ANNULE" | "REMBOURSE";
  createdAt: Date;
  /** Qui a créé la commande (une commande manuelle) : l'assistant peut valider le paiement des siennes tout de suite. */
  createdById: string | null;
  /** Lien WhatsApp vers le client avec le message de relance complet, si on a son numéro. */
  whatsappUrl: string | null;
  lastChase: ChaseInfo;
  /** Relance par e-mail encore possible (paiement en ligne, jamais relancé par e-mail). */
  canEmailReminder: boolean;
};

const ORDER_INCLUDE = {
  product: { select: { name: true, slug: true } },
  service: { select: { name: true } },
  profile: {
    select: { id: true, name: true, email: true, phone: true, country: true },
  },
  events: {
    where: { type: CHASE_EVENT_TYPE },
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: { createdAt: true, actorLabel: true },
  },
} as const;

export async function toAssistantRows<
  T extends {
    id: string;
    quantity: number;
    amount: number;
    status: AssistantOrderRow["status"];
    channel: "BOUTIQUE" | "WHATSAPP";
    paymentProvider: "SASPAY" | "WHATSAPP_MANUAL";
    reminderSentAt: Date | null;
    createdAt: Date;
    createdById: string | null;
    product: { name: string; slug: string } | null;
    service: { name: string } | null;
    profile: {
      name: string;
      email: string | null;
      phone: string | null;
      country: string | null;
    };
    events: { createdAt: Date; actorLabel: string | null }[];
  },
>(orders: T[]): Promise<AssistantOrderRow[]> {
  const deliveryBySlug = new Map(
    (await getAllProducts()).map((product) => [product.slug, product.delivery]),
  );
  return orders.map((order) => {
    const unpaid = order.status === "EN_ATTENTE" || order.status === "ECHOUE";
    const phone = order.profile.phone;
    const chase = order.events[0];
    return {
      id: order.id,
      ref: order.id.slice(0, 8).toUpperCase(),
      clientName: order.profile.name,
      phone: phone ? displayPhone(phone) || phone : null,
      productName: order.product?.name ?? order.service?.name ?? "Commande",
      quantity: order.quantity,
      amount: order.amount,
      status: order.status,
      createdAt: order.createdAt,
      createdById: order.createdById,
      whatsappUrl:
        unpaid && phone
          ? whatsappLinkTo(
              phone,
              reminderMessageForOrder(order, {
                email: order.profile.email,
                delivery: order.product
                  ? deliveryBySlug.get(order.product.slug)
                  : undefined,
              }),
              order.profile.country,
            )
          : null,
      lastChase: chase
        ? { at: chase.createdAt, by: chase.actorLabel ?? "—" }
        : null,
      canEmailReminder:
        unpaid &&
        order.paymentProvider === "SASPAY" &&
        order.reminderSentAt === null,
    };
  });
}

/**
 * Les commandes candidates à la relance, telles que la base les connaît : paiement en attente ou
 * échoué, créées depuis au moins une heure, à partir du premier jour visible de l'assistant (et au
 * plus quatorze jours), dont le client n'a pas déjà payé ce produit autrement. NE vérifie PAS
 * auprès de la passerelle de paiement (voir listVerifiedFollowUps).
 */
export async function listDueOrders(now: Date, db: Db) {
  const { newerThan, olderThan } = followUpWindow(now);
  const candidates = await db.order.findMany({
    where: {
      status: { in: [...FOLLOW_UP_STATUSES] },
      createdAt: { gt: newerThan, lte: olderThan },
    },
    include: ORDER_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: 300,
  });

  const productIds = [
    ...new Set(
      candidates.flatMap((order) => (order.productId ? [order.productId] : [])),
    ),
  ];
  const profileIds = [...new Set(candidates.map((order) => order.profileId))];
  const paidElsewhere =
    productIds.length > 0
      ? await db.order.findMany({
          where: {
            status: "PAYE",
            productId: { in: productIds },
            profileId: { in: profileIds },
          },
          select: { profileId: true, productId: true },
        })
      : [];
  const paid = new Set(
    paidElsewhere.map((order) => `${order.profileId}:${order.productId}`),
  );
  return candidates.filter(
    (order) =>
      !order.productId || !paid.has(`${order.profileId}:${order.productId}`),
  );
}

/**
 * La liste « À relancer » SANS appel à la passerelle de paiement : rapide, pour le menu, la cloche
 * et le tableau de bord. La page de relances et le rapport par e-mail, eux, vérifient d'abord.
 */
export async function listFollowUps(
  now: Date = new Date(),
  db: Db = prisma,
): Promise<AssistantOrderRow[]> {
  return sortFollowUps(await toAssistantRows(await listDueOrders(now, db)));
}

/** Une seule lecture par requête (le menu et la page demandent la même liste). */
export const getFollowUps = cache(async () => listFollowUps());

/** Les commandes manuelles créées par cet assistant, de la plus récente à la plus ancienne. */
export async function listAssistantOrders(
  assistantId: string,
  db: Db = prisma,
): Promise<AssistantOrderRow[]> {
  const orders = await db.order.findMany({
    where: { createdById: assistantId },
    include: ORDER_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return toAssistantRows(orders);
}
