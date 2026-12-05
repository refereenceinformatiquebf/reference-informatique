import "server-only";
import type { OrderLine } from "@/components/admin/order-lines";
import { getAllProducts } from "@/lib/catalog/live";
import { reminderMessageForOrder } from "@/lib/checkout/reminder-message";
import { getClientEmail } from "@/lib/orders";
import { whatsappLinkTo } from "@/lib/site";

type LineOrder = Parameters<typeof reminderMessageForOrder>[0] & {
  id: string;
  amount: number;
  createdAt: Date;
  paidAt: Date | null;
  manual: boolean;
  status: OrderLine["status"];
  channel: OrderLine["channel"];
  deliveryStatus: OrderLine["deliveryStatus"];
  profile: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    country: string | null;
  };
};

/**
 * Lignes de la liste des commandes (composant OrderLines). Les commandes non
 * payées reçoivent le bouton de relance WhatsApp, avec le message complet
 * (lib/checkout/reminder-message.ts) ; l'adresse du client est cherchée côté
 * compte quand son profil ne la porte pas.
 */
export async function toOrderLines(orders: LineOrder[]): Promise<OrderLine[]> {
  const deliveryBySlug = new Map(
    (await getAllProducts()).map((product) => [product.slug, product.delivery]),
  );
  return Promise.all(
    orders.map(async (order) => {
      const unpaid = order.status === "EN_ATTENTE" || order.status === "ECHOUE";
      const whatsappUrl =
        unpaid && order.profile.phone
          ? whatsappLinkTo(
              order.profile.phone,
              reminderMessageForOrder(order, {
                email: await getClientEmail(order.profile),
                delivery: order.product
                  ? deliveryBySlug.get(order.product.slug)
                  : undefined,
              }),
              order.profile.country,
            )
          : null;
      return {
        id: order.id,
        clientName: order.profile.name,
        productName: order.product?.name ?? order.service?.name ?? "—",
        quantity: order.quantity,
        amount: order.amount,
        status: order.status,
        channel: order.channel,
        createdAt: order.createdAt,
        paidAt: order.paidAt,
        manual: order.manual,
        deliveryStatus: order.deliveryStatus,
        whatsappUrl,
      };
    }),
  );
}
