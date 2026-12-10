import "server-only";
import { prisma } from "@/lib/prisma/client";
import { syncSaspayOrder } from "@/lib/payments/saspay-sync";
import { sendPendingOrdersDigest } from "@/lib/email/send";
import { listReportAssistants, livePorts } from "@/lib/availability/live";
import { runFollowUpReport } from "@/lib/availability/report-flow";
import { getClientEmail } from "@/lib/orders";
import { displayPhone } from "@/lib/phone";
import { getAllProducts } from "@/lib/catalog/live";
import { reminderMessageForOrder } from "./reminder-message";
import { whatsappLinkTo, SITE } from "@/lib/site";
import { timeAgo } from "@/lib/format";
import type { PendingOrderDigestRow } from "@/lib/email/templates/pending-orders-digest";

const MAX_ROWS = 100;

/**
 * Rapport des commandes à relancer (9h/13h/19h, voir vercel.json). Ce sont les ASSISTANTS qui
 * relancent : s'il en existe au moins un avec une adresse e-mail, il reçoit le rapport (liste
 * vérifiée auprès de SasPay, jamais d'e-mail client) — sauf s'il s'est déclaré indisponible, auquel
 * cas le propriétaire le reçoit jusqu'à son retour (voir lib/availability/report-flow.ts).
 * Sans assistant, le rapport complet va au propriétaire : il ne disparaît jamais.
 */
export async function sendPendingOrdersReport() {
  const assistants = await listReportAssistants();
  if (assistants.length === 0) return sendAdminReport();
  return runFollowUpReport(livePorts, assistants);
}

/**
 * Rapport admin des commandes EN_ATTENTE/ECHOUE
 * jamais encore signalées (adminDigestSentAt) — une commande n'apparaît
 * qu'une seule fois dans ces rapports, même si elle reste impayée des jours
 * plus tard. Revérifie chaque commande SasPay en attente avant de la
 * signaler : un paiement confirmé entre-temps (webhook reçu juste avant ce
 * cron) ne doit jamais déclencher un appel inutile au client.
 */
async function sendAdminReport() {
  const candidates = await prisma.order.findMany({
    where: {
      status: { in: ["EN_ATTENTE", "ECHOUE"] },
      adminDigestSentAt: null,
    },
    include: { product: true, service: true, profile: true },
    orderBy: { createdAt: "desc" },
    take: MAX_ROWS,
  });

  const toReport: typeof candidates = [];
  let recovered = 0;
  for (const order of candidates) {
    if (
      order.status === "EN_ATTENTE" &&
      order.paymentProvider === "SASPAY" &&
      order.providerSessionId
    ) {
      try {
        const nowPaid = await syncSaspayOrder(order);
        if (nowPaid) {
          await prisma.order.update({
            where: { id: order.id },
            data: { adminDigestSentAt: new Date() },
          });
          recovered += 1;
          continue;
        }
      } catch (error) {
        console.error(
          `[rapport-commandes] revérification échouée (${order.id}) :`,
          error,
        );
      }
    }
    toReport.push(order);
  }

  const deliveryBySlug = new Map(
    (await getAllProducts()).map((product) => [product.slug, product.delivery]),
  );

  const rows: PendingOrderDigestRow[] = await Promise.all(
    toReport.map(async (order) => {
      const email = await getClientEmail(order.profile);
      return {
        reference: order.id.slice(0, 8).toUpperCase(),
        clientName: order.profile.name,
        clientPhone: displayPhone(order.profile.phone) || null,
        clientCountry: order.profile.country,
        clientEmail: email,
        productName: order.product?.name ?? order.service?.name ?? "—",
        amount: order.amount,
        status: order.status === "ECHOUE" ? "ECHOUE" : "EN_ATTENTE",
        createdAgo: timeAgo(order.createdAt),
        whatsappUrl: order.profile.phone
          ? whatsappLinkTo(
              order.profile.phone,
              reminderMessageForOrder(order, {
                email,
                delivery: order.product
                  ? deliveryBySlug.get(order.product.slug)
                  : undefined,
              }),
              order.profile.country,
            )
          : null,
        adminUrl: `${SITE.url}/admin/commandes/${order.id}`,
      };
    }),
  );

  await sendPendingOrdersDigest(rows);
  if (toReport.length > 0) {
    await prisma.order.updateMany({
      where: { id: { in: toReport.map((o) => o.id) } },
      data: { adminDigestSentAt: new Date() },
    });
  }
  return { reported: toReport.length, recovered };
}
