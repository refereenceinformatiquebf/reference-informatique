import "server-only";
import { prisma } from "@/lib/prisma/client";
import { CHASE_EVENT_TYPE, isFollowUpDue } from "./rules";

/**
 * La commande, seulement si elle est bien « à relancer » maintenant (même règle que la liste : y
 * compris le premier jour visible de l'assistant, donc une ancienne commande est « introuvable »).
 * Partagée par les actions de relance et par « le client a payé » : aucune ne peut toucher une commande
 * que la liste ne lui montrerait pas. Usage serveur seulement : ces champs ne vont jamais à l'écran.
 */
export async function followUpOrder(orderId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return null;
  const order = await prisma.order.findUnique({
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
  if (!order || !isFollowUpDue(order, new Date())) return null;
  return order;
}
