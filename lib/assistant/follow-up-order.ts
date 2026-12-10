import "server-only";
import { prisma } from "@/lib/prisma/client";
import { CHASE_EVENT_TYPE, canAssistantMarkPaid, isFollowUpDue } from "./rules";

/** Les champs d'une commande dont les actions de l'assistant ont besoin. Usage serveur : jamais à l'écran. */
async function loadOrder(orderId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return null;
  return prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      status: true,
      amount: true,
      createdAt: true,
      createdById: true,
      paymentProvider: true,
      providerSessionId: true,
      events: {
        where: { type: CHASE_EVENT_TYPE },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
    },
  });
}

/**
 * La commande, seulement si elle est bien « à relancer » maintenant (même règle que la liste : y
 * compris le premier jour visible de l'assistant, donc une ancienne commande est « introuvable »).
 * Pour les actions de relance : aucune ne peut toucher une commande que la liste ne lui montrerait pas.
 */
export async function followUpOrder(orderId: string) {
  const order = await loadOrder(orderId);
  if (!order || !isFollowUpDue(order, new Date())) return null;
  return order;
}

/**
 * La commande, seulement si l'assistant peut noter qu'elle est payée : une commande qu'il a créée,
 * ou une de sa liste « À relancer », et dans les deux cas encore impayée.
 */
export async function payableOrder(orderId: string, assistantId: string) {
  const order = await loadOrder(orderId);
  if (!order || !canAssistantMarkPaid(order, assistantId, new Date())) {
    return null;
  }
  return order;
}
