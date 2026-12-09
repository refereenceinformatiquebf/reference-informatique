import "server-only";
import { prisma } from "@/lib/prisma/client";
import type { AdminCounts } from "@/lib/admin/nav";

/** Compteurs affichés en pastilles dans le menu et dans la cloche de l'administration. */
export async function adminBadgeCounts(): Promise<AdminCounts> {
  try {
    const [quotes, messages, toPrepare, enRoute, whatsapp] = await Promise.all([
      prisma.quoteRequest.count({ where: { status: "NOUVEAU" } }),
      prisma.contactMessage.count({ where: { handled: false } }),
      prisma.order.count({
        where: { status: "PAYE", deliveryStatus: "A_PREPARER" },
      }),
      prisma.order.count({
        where: { status: "PAYE", deliveryStatus: "EN_LIVRAISON" },
      }),
      prisma.order.count({
        where: { status: "EN_ATTENTE", paymentProvider: "WHATSAPP_MANUAL" },
      }),
    ]);
    return {
      quotes,
      messages,
      deliveries: toPrepare + enRoute,
      toPrepare,
      enRoute,
      whatsapp,
    };
  } catch (error) {
    console.error("[admin] compteurs indisponibles :", error);
    return {
      quotes: 0,
      messages: 0,
      deliveries: 0,
      toPrepare: 0,
      enRoute: 0,
      whatsapp: 0,
    };
  }
}

export type AdminBadgeCounts = AdminCounts;
