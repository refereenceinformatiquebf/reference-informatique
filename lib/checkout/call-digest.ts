import "server-only";
import { prisma } from "@/lib/prisma/client";
import { syncSaspayOrder } from "@/lib/payments/saspay-sync";
import {
  sendAssistantFollowUpDigest,
  sendPendingOrdersDigest,
} from "@/lib/email/send";
import { listVerifiedFollowUps } from "@/lib/assistant/verified-follow-ups";
import {
  EXTRA_REPORT_EMAILS_KEY,
  reportRecipients,
} from "@/lib/assistant/report-recipients";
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
 * relancent : s'il en existe au moins un avec une adresse e-mail, c'est lui qui reçoit le rapport
 * (liste vérifiée auprès de SasPay, jamais d'e-mail client) et le propriétaire ne le reçoit plus.
 * Sans assistant, le rapport complet continue d'aller au propriétaire : il ne disparaît jamais.
 */
export async function sendPendingOrdersReport() {
  const assistants = (
    await prisma.profile.findMany({
      where: { role: "ASSISTANT", email: { not: null } },
      select: { email: true, name: true },
    })
  ).flatMap((profile) =>
    profile.email ? [{ email: profile.email, name: profile.name }] : [],
  );
  if (assistants.length === 0) return sendAdminReport();
  // Adresses supplémentaires de l'assistant (une deuxième boîte), en plus de celle de son compte.
  const extra = await prisma.siteSetting.findUnique({
    where: { key: EXTRA_REPORT_EMAILS_KEY },
  });
  return sendAssistantReport(reportRecipients(assistants, extra?.value));
}

/**
 * Rapport pour les assistants : les commandes à relancer d'après LEURS règles (à partir de leur
 * premier jour visible, au moins une heure, jamais un client qui a payé), après vérification du
 * paiement auprès de SasPay. Une commande n'est signalée qu'une fois (même drapeau que le rapport du
 * propriétaire) ; pas de message « rien à signaler » ; une commande déjà relancée depuis l'espace
 * n'est pas re-signalée.
 */
async function sendAssistantReport(
  recipients: { email: string; name?: string }[],
) {
  const { rows, recovered, unverified } = await listVerifiedFollowUps();
  const alreadyReported =
    rows.length > 0
      ? await prisma.order.findMany({
          where: {
            id: { in: rows.map((row) => row.id) },
            adminDigestSentAt: { not: null },
          },
          select: { id: true },
        })
      : [];
  const seen = new Set(alreadyReported.map((order) => order.id));
  const fresh = rows.filter((row) => !seen.has(row.id) && !row.lastChase);
  if (fresh.length === 0) {
    return { audience: "assistant", reported: 0, recovered, unverified };
  }

  const digestRows: PendingOrderDigestRow[] = fresh.map((row) => ({
    reference: row.ref,
    clientName: row.clientName,
    clientPhone: row.phone,
    clientCountry: null,
    clientEmail: null,
    productName: row.productName,
    amount: row.amount,
    status: row.status === "ECHOUE" ? "ECHOUE" : "EN_ATTENTE",
    createdAgo: timeAgo(row.createdAt),
    whatsappUrl: row.whatsappUrl,
    adminUrl: `${SITE.url}/assistant/relances`,
  }));
  await sendAssistantFollowUpDigest(recipients, digestRows);
  await prisma.order.updateMany({
    where: { id: { in: fresh.map((row) => row.id) } },
    data: { adminDigestSentAt: new Date() },
  });
  return {
    audience: "assistant",
    reported: fresh.length,
    recovered,
    unverified,
  };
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
