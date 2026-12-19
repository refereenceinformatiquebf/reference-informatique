import "server-only";
import { render } from "@react-email/render";
import type { ReactElement } from "react";
import { prisma } from "@/lib/prisma/client";
import { SITE } from "@/lib/site";
import { formatDate, formatPrice } from "@/lib/format";
import type { DeliveryMode } from "@/lib/catalog/types";
import { getBrevoClient } from "./client";
import { activeEmailProvider } from "./provider";
import { getResendClient } from "./resend-client";
import { emailSafeProductName } from "./safe-name";
import { OrderConfirmationEmail } from "./templates/order-confirmation";
import { PaymentConfirmationEmail } from "./templates/payment-confirmation";
import { AccessGrantedEmail } from "./templates/access-granted";
import {
  NewOrderAdminEmail,
  type OrderAlertProps,
} from "./templates/new-order-admin";
import {
  DevisReceivedClientEmail,
  DevisReceivedAdminEmail,
} from "./templates/devis-received";
import {
  ContactMessageAdminEmail,
  ContactReceivedClientEmail,
} from "./templates/contact-message";
import { DeliveryUpdateEmail } from "./templates/delivery-update";
import { RefundNoticeEmail } from "./templates/refund-notice";
import { AttestationDeliveryEmail } from "./templates/attestation-delivery";
import { ReceiptDeliveryEmail } from "./templates/receipt-delivery";
import { WhatsappClientConfirmationEmail } from "./templates/whatsapp-client-confirmation";
import { WhatsappClientReceiptEmail } from "./templates/whatsapp-client-receipt";
import {
  SERVICES_URL,
  SHOP_URL,
  otherServices,
} from "@/lib/whatsapp-clients/other-services";
import { AdminReplyEmail } from "./templates/admin-reply";
import { AuthLinkEmail, type AuthLinkKind } from "./templates/auth-link";
import { LicenceStockAlertEmail } from "./templates/licence-stock-alert";
import { OrderLinksEmail, type OrderLinkItem } from "./templates/order-links";
import { PaymentReminderEmail } from "./templates/payment-reminder";
import { LicenceReadyEmail } from "./templates/licence-ready";
import {
  PendingOrdersDigestEmail,
  type PendingOrderDigestRow,
} from "./templates/pending-orders-digest";
import { AssistantAbsenceEmail } from "./templates/assistant-absence";
import { isPlaceholderEmail } from "@/lib/checkout/placeholder-email";
import { noticeCopy } from "@/lib/availability/notice-copy";
import type { OwnerNotice } from "@/lib/availability/report-flow";
import { untilLabel } from "@/lib/availability/rules";

// Adresse d'expédition, la même pour Resend et pour Brevo (repli) ; le nom de la
// variable date de l'époque Brevo seul.
const SENDER = {
  name: SITE.name,
  email: process.env.BREVO_SENDER_EMAIL ?? "hello@reference-informatique.com",
};

type Recipient = { email: string; name?: string };

/** Destinataires des alertes internes : ADMIN_NOTIFICATION_EMAIL, une ou
 * plusieurs adresses séparées par des virgules. */
export function adminRecipients(): Recipient[] {
  const raw =
    process.env.ADMIN_NOTIFICATION_EMAIL ??
    "nosservicesinformatiques@gmail.com";
  return raw
    .split(",")
    .map((email) => email.trim())
    .filter(Boolean)
    .map((email) => ({ email }));
}

const ADMIN_REPLY_TO: Recipient = {
  email: adminRecipients()[0]?.email ?? SENDER.email,
  name: SITE.name,
};

export class EmailSendError extends Error {}

async function writeLog(entry: {
  to: Recipient[];
  subject: string;
  template: string;
  status: "SENT" | "FAILED" | "SKIPPED";
  error?: string;
  providerId?: string;
  relatedOrderId?: string;
}) {
  try {
    await prisma.emailLog.createMany({
      data: entry.to.map((recipient) => ({
        toEmail: recipient.email,
        subject: entry.subject,
        template: entry.template,
        status: entry.status,
        error: entry.error?.slice(0, 500),
        providerId: entry.providerId,
        relatedOrderId: entry.relatedOrderId,
      })),
    });
  } catch (error) {
    console.error("[email] journalisation impossible :", error);
  }
}

/**
 * Point d'envoi unique. Chaque envoi laisse une trace (table email_log), y
 * compris les échecs, pour que l'équipe voie ce qui n'est pas parti. En
 * développement (pas de clé configurée), rien n'est envoyé et l'envoi est
 * noté « SKIPPED » — voir aussi /dev/emails pour un aperçu visuel des
 * gabarits.
 */
async function sendEmail(params: {
  to: Recipient | Recipient[];
  subject: string;
  react: ReactElement;
  template: string;
  /** Adresse qui reçoit les réponses (par défaut : la boîte de l'équipe). */
  replyTo?: Recipient;
  relatedOrderId?: string;
  /** Pièces jointes (attestation, reçu en PDF). */
  attachments?: { filename: string; content: Buffer }[];
}) {
  const requested = Array.isArray(params.to) ? params.to : [params.to];
  // Un client qui a commandé sans e-mail a une adresse « technique » : on ne lui écrit JAMAIS
  // (voir lib/checkout/placeholder-email.ts). Si personne d'autre ne reçoit ce message, on le note.
  const recipients = requested.filter(
    (recipient) => !isPlaceholderEmail(recipient.email),
  );
  if (recipients.length === 0) {
    await writeLog({
      to: requested,
      subject: params.subject,
      template: params.template,
      status: "SKIPPED",
      relatedOrderId: params.relatedOrderId,
    });
    return;
  }
  const html = await render(params.react);
  const provider = activeEmailProvider();

  if (!provider) {
    console.info(
      `[email:dev] À ${recipients.map((r) => r.email).join(", ")} — "${params.subject}" (RESEND_API_KEY / BREVO_API_KEY absents, non envoyé réellement)`,
    );
    await writeLog({
      to: recipients,
      subject: params.subject,
      template: params.template,
      status: "SKIPPED",
      relatedOrderId: params.relatedOrderId,
    });
    return;
  }

  try {
    let providerId: string | undefined;
    if (provider === "resend") {
      const replyTo = params.replyTo ?? ADMIN_REPLY_TO;
      const { data, error } = await getResendClient().emails.send({
        from: `${SENDER.name} <${SENDER.email}>`,
        replyTo: `${replyTo.name ?? SITE.name} <${replyTo.email}>`,
        to: recipients.map((r) =>
          r.name ? `${r.name} <${r.email}>` : r.email,
        ),
        subject: params.subject,
        html,
        ...(params.attachments ? { attachments: params.attachments } : {}),
      });
      if (error) throw new Error(error.message);
      providerId = data?.id;
    } else {
      const response =
        await getBrevoClient().transactionalEmails.sendTransacEmail({
          sender: SENDER,
          // Les clients répondent à « cet email » : la réponse doit arriver
          // dans la boîte de l'équipe, même si l'adresse d'expédition n'a pas
          // de boîte de réception.
          replyTo: params.replyTo ?? ADMIN_REPLY_TO,
          to: recipients,
          subject: params.subject,
          htmlContent: html,
          ...(params.attachments
            ? {
                attachment: params.attachments.map((file) => ({
                  name: file.filename,
                  content: file.content.toString("base64"),
                })),
              }
            : {}),
        });
      providerId =
        response && typeof response === "object" && "messageId" in response
          ? String((response as { messageId?: unknown }).messageId ?? "")
          : undefined;
    }
    await writeLog({
      to: recipients,
      subject: params.subject,
      template: params.template,
      status: "SENT",
      providerId: providerId || undefined,
      relatedOrderId: params.relatedOrderId,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await writeLog({
      to: recipients,
      subject: params.subject,
      template: params.template,
      status: "FAILED",
      error: message,
      relatedOrderId: params.relatedOrderId,
    });
    throw new EmailSendError(message);
  }
}

/* ------------------------------ Commandes ------------------------------ */

export async function sendOrderConfirmation(params: {
  to: string;
  clientName: string;
  productName: string;
  amount: number;
  quantity?: number;
  delivery?: DeliveryMode;
  channel?: "BOUTIQUE" | "WHATSAPP";
  shipping?: { city: string; address: string } | null;
  orderId?: string;
  /** Lien personnel de la commande (suivi, reprise du paiement, accès). */
  trackUrl?: string;
}) {
  const productName = emailSafeProductName(params.productName);
  await sendEmail({
    to: { email: params.to, name: params.clientName },
    subject: `Commande reçue — ${productName}`,
    react: OrderConfirmationEmail({ ...params, productName }),
    template: "order-confirmation",
    relatedOrderId: params.orderId,
  });
}

export async function sendPaymentConfirmation(params: {
  to: string;
  clientName: string;
  productName: string;
  amount: number;
  quantity?: number;
  delivery?: DeliveryMode;
  orderId: string;
  /** Lien personnel de la commande : ouvre l'achat sans mot de passe. */
  ctaUrl?: string;
  /** Repli : chemin dans l'espace client (à n'utiliser que sans lien personnel). */
  ctaPath?: string;
  /** Renseignés uniquement pour une livraison "licence-edn". */
  licenceKey?: string | null;
  installerUrl?: string | null;
  /** Date du paiement ; à défaut, aujourd'hui (l'e-mail part au moment du paiement). */
  paidAt?: Date | null;
}) {
  const productName = emailSafeProductName(params.productName);
  await sendEmail({
    to: { email: params.to, name: params.clientName },
    subject: `Paiement confirmé — ${productName}`,
    react: PaymentConfirmationEmail({
      ...params,
      productName,
      paidOn: formatDate(params.paidAt ?? new Date()),
      orderRef: params.orderId.slice(0, 8).toUpperCase(),
      ctaUrl:
        params.ctaUrl ?? `${SITE.url}${params.ctaPath ?? "/espace-client"}`,
    }),
    template: "payment-confirmation",
    relatedOrderId: params.orderId,
  });
}

/** Relance unique d'une commande dont le paiement n'a pas été terminé. */
export async function sendPaymentReminder(params: {
  to: string;
  clientName: string;
  productName: string;
  amount: number;
  quantity?: number;
  orderId: string;
  trackUrl: string;
  licence?: boolean;
  /** Mode de remise du produit : dit au client ce qu'il reçoit après paiement. */
  delivery?: DeliveryMode;
  /** Date de la commande (message d'assistance du pack). */
  orderedAt?: Date | null;
}) {
  const productName = emailSafeProductName(params.productName);
  await sendEmail({
    to: { email: params.to, name: params.clientName },
    subject: `Votre commande vous attend — ${productName}`,
    react: PaymentReminderEmail({
      ...params,
      clientEmail: params.to,
      productName,
      orderedOn: params.orderedAt ? formatDate(params.orderedAt) : undefined,
    }),
    template: "payment-reminder",
    relatedOrderId: params.orderId,
    replyTo: ADMIN_REPLY_TO,
  });
}

/** La licence d'un client qui avait payé sans l'avoir reçue est maintenant disponible. */
export async function sendLicenceReady(params: {
  to: string;
  clientName: string;
  productName: string;
  orderId: string;
  ctaUrl: string;
  /** Date du paiement (message d'assistance du pack). */
  paidAt?: Date | null;
}) {
  const productName = emailSafeProductName(params.productName);
  await sendEmail({
    to: { email: params.to, name: params.clientName },
    subject: `Votre pack est prêt — ${productName}`,
    react: LicenceReadyEmail({
      ...params,
      productName,
      paidOn: params.paidAt ? formatDate(params.paidAt) : undefined,
    }),
    template: "licence-ready",
    relatedOrderId: params.orderId,
    replyTo: ADMIN_REPLY_TO,
  });
}

/** « Retrouver ma commande » : les liens personnels des commandes récentes. */
export async function sendOrderLinks(params: {
  to: Recipient;
  items: OrderLinkItem[];
}) {
  await sendEmail({
    to: params.to,
    subject: "Vos commandes — Référence Informatique",
    react: OrderLinksEmail({ name: params.to.name, items: params.items }),
    template: "order-links",
    replyTo: ADMIN_REPLY_TO,
  });
}

/** Alerte interne : stock local de licences EDN bas ou épuisé (voir lib/licences/stock.ts). */
export async function sendLicenceStockAlert(params: {
  milestone: "low" | "empty";
  available: number;
}) {
  const subject =
    params.milestone === "empty"
      ? "Stock de licences épuisé"
      : "Stock de licences bas";
  await sendEmail({
    to: adminRecipients(),
    subject,
    react: LicenceStockAlertEmail({
      ...params,
      adminUrl: `${SITE.url}/admin/licences`,
    }),
    template: "licence-stock-alert",
  });
}

/** Accès accordé par l'équipe, sans paiement (geste commercial, support). */
export async function sendAccessGranted(params: {
  to: string;
  clientName: string;
  productName: string;
}) {
  const productName = emailSafeProductName(params.productName);
  await sendEmail({
    to: { email: params.to, name: params.clientName },
    subject: `Votre accès est prêt — ${productName}`,
    react: AccessGrantedEmail({ ...params, productName, siteUrl: SITE.url }),
    template: "access-granted",
  });
}

/** Alerte à l'équipe : commande enregistrée, ou paiement reçu. */
export async function sendOrderAlert(
  params: Omit<OrderAlertProps, "adminUrl"> & { orderId: string },
) {
  const subject =
    params.event === "paid"
      ? params.shipping
        ? `Paiement reçu, clé à livrer — ${params.productName}`
        : `Paiement reçu — ${params.productName}`
      : `Nouvelle commande — ${params.productName}`;
  await sendEmail({
    to: adminRecipients(),
    subject,
    react: NewOrderAdminEmail({
      ...params,
      adminUrl: `${SITE.url}/admin/commandes/${params.orderId}`,
    }),
    template: params.event === "paid" ? "order-paid-admin" : "order-new-admin",
    relatedOrderId: params.orderId,
    // « Répondre » écrit au client quand son adresse est connue.
    replyTo: params.clientEmail
      ? { email: params.clientEmail, name: params.clientName }
      : undefined,
  });
}

/** Rapport interne (9h/13h/19h) des commandes non finalisées jamais encore signalées — voir lib/checkout/call-digest.ts. */
export async function sendPendingOrdersDigest(rows: PendingOrderDigestRow[]) {
  await sendEmail({
    to: adminRecipients(),
    subject:
      rows.length > 0
        ? `${rows.length} commande${rows.length > 1 ? "s" : ""} à relancer`
        : "Rien à signaler — aucune commande en attente",
    react: PendingOrdersDigestEmail({ rows }),
    template: "pending-orders-digest",
  });
}

/**
 * Le même rapport, adressé AUX ASSISTANTS : c'est eux qui relancent désormais. Jamais d'adresse
 * e-mail de client dans les lignes, et le lien mène à leur espace (voir lib/checkout/call-digest.ts).
 * Un envoi par assistant : chacun reçoit son propre message.
 */
export async function sendAssistantFollowUpDigest(
  recipients: Recipient[],
  rows: PendingOrderDigestRow[],
) {
  for (const recipient of recipients) {
    await sendEmail({
      to: [recipient],
      subject: `${rows.length} commande${rows.length > 1 ? "s" : ""} à relancer`,
      react: PendingOrdersDigestEmail({ rows, audience: "assistant" }),
      template: "pending-orders-digest",
    });
  }
}

/** Le rapport reçu par le propriétaire quand tous les assistants sont absents. */
export async function sendCoverFollowUpDigest(
  rows: PendingOrderDigestRow[],
  absent: { name: string; until: string }[],
) {
  const note = `${absent
    .map((a) => `${a.name} est indisponible ${untilLabel(a.until)}.`)
    .join(
      " ",
    )} C'est vous qui recevez les commandes à relancer pendant ce temps.`;
  await sendEmail({
    to: adminRecipients(),
    subject: `${rows.length} commande${rows.length > 1 ? "s" : ""} à relancer — ${absent.map((a) => a.name).join(", ")} indisponible`,
    react: PendingOrdersDigestEmail({ rows, note }),
    template: "pending-orders-digest",
  });
}

/** Avis d'absence d'un assistant (déclarée, commencée, annulée, retour), au propriétaire. */
export async function sendAbsenceNotice(notice: OwnerNotice) {
  const copy = noticeCopy(notice);
  await sendEmail({
    to: adminRecipients(),
    subject: copy.subject,
    react: AssistantAbsenceEmail({
      heading: copy.subject,
      paragraphs: copy.paragraphs,
      waiting: copy.showWaiting ? notice.waiting : [],
      adminUrl: `${SITE.url}/admin/equipe`,
    }),
    template: "assistant-absence",
  });
}

export async function sendDeliveryUpdate(params: {
  to: string;
  clientName: string;
  productName: string;
  status: "EN_LIVRAISON" | "LIVREE";
  orderId: string;
}) {
  const productName = emailSafeProductName(params.productName);
  await sendEmail({
    to: { email: params.to, name: params.clientName },
    subject:
      params.status === "EN_LIVRAISON"
        ? `Votre clé est en route — ${productName}`
        : `Votre clé vous a été remise — ${productName}`,
    react: DeliveryUpdateEmail({ ...params, productName }),
    template: "delivery-update",
    relatedOrderId: params.orderId,
  });
}

export async function sendRefundNotice(params: {
  to: string;
  clientName: string;
  productName: string;
  amount: number;
  orderId: string;
  licence?: boolean;
  /** Date du paiement remboursé (message d'assistance du pack). */
  paidAt?: Date | null;
}) {
  const productName = emailSafeProductName(params.productName);
  await sendEmail({
    to: { email: params.to, name: params.clientName },
    subject: `Remboursement — ${productName}`,
    react: RefundNoticeEmail({
      ...params,
      productName,
      paidOn: params.paidAt ? formatDate(params.paidAt) : undefined,
    }),
    template: "refund-notice",
    relatedOrderId: params.orderId,
  });
}

/** Remet le reçu de paiement d'une commande : le PDF part en pièce jointe. */
export async function sendReceiptEmail(params: {
  to: string;
  clientName: string;
  productName: string;
  amount: number;
  receiptNumber: string;
  orderId: string;
  pdf: Buffer;
}) {
  const productName = emailSafeProductName(params.productName);
  await sendEmail({
    to: { email: params.to, name: params.clientName },
    subject: `Votre reçu de paiement ${params.receiptNumber}`,
    react: ReceiptDeliveryEmail({
      clientName: params.clientName,
      productName,
      amount: params.amount,
      receiptNumber: params.receiptNumber,
    }),
    template: "receipt",
    relatedOrderId: params.orderId,
    attachments: [
      { filename: `Recu-${params.receiptNumber}.pdf`, content: params.pdf },
    ],
  });
}

/* ------------------- Clients WhatsApp (base de l'assistant) ------------------- */

/**
 * Objet et gabarit de l'e-mail de confirmation d'un client WhatsApp. Construit à part de
 * l'envoi : l'administration et l'espace de l'assistant en montrent un aperçu EXACT avant tout
 * envoi réel. Le nom du service passe par `emailSafeProductName` (comme tout nom de produit dans
 * un e-mail) et n'est jamais dans l'objet.
 */
function whatsappClientConfirmation(params: {
  firstName: string;
  serviceName: string;
  amountPaid: number | null;
  servedOn: Date;
}) {
  return {
    subject: "Votre service Référence Informatique est bien enregistré",
    react: WhatsappClientConfirmationEmail({
      firstName: params.firstName,
      serviceName: emailSafeProductName(params.serviceName),
      dateLabel: formatDate(params.servedOn),
      amountLabel: params.amountPaid ? formatPrice(params.amountPaid) : null,
      otherServices: otherServices(),
      servicesUrl: SERVICES_URL,
      shopUrl: SHOP_URL,
    }),
  };
}

/** HTML exact de l'e-mail de confirmation (aperçu de l'administration et de l'assistant). */
export async function renderWhatsappClientConfirmationPreview(params: {
  firstName: string;
  serviceName: string;
  amountPaid: number | null;
  servedOn: Date;
}): Promise<{ subject: string; html: string }> {
  const { subject, react } = whatsappClientConfirmation(params);
  return { subject, html: await render(react) };
}

/** Envoie au client WhatsApp son e-mail de confirmation (journalisé dans « E-mails envoyés »). */
export async function sendWhatsappClientConfirmation(params: {
  to: string;
  firstName: string;
  serviceName: string;
  amountPaid: number | null;
  servedOn: Date;
}) {
  const { subject, react } = whatsappClientConfirmation(params);
  await sendEmail({
    to: { email: params.to, name: params.firstName },
    subject,
    react,
    template: "whatsapp-client",
  });
}

/** Objet et gabarit de l'e-mail de reçu d'un client WhatsApp (partagés avec son aperçu). */
function whatsappClientReceipt(params: {
  firstName: string;
  serviceName: string;
  amountPaid: number;
  receiptNumber: string;
}) {
  return {
    subject: `Votre reçu de paiement ${params.receiptNumber}`,
    react: WhatsappClientReceiptEmail({
      firstName: params.firstName,
      serviceName: emailSafeProductName(params.serviceName),
      amountLabel: formatPrice(params.amountPaid),
      receiptNumber: params.receiptNumber,
      otherServices: otherServices(),
      servicesUrl: SERVICES_URL,
      shopUrl: SHOP_URL,
    }),
  };
}

/** HTML exact de l'e-mail de reçu (aperçu de l'administration). */
export async function renderWhatsappClientReceiptPreview(params: {
  firstName: string;
  serviceName: string;
  amountPaid: number;
  receiptNumber: string;
}): Promise<{ subject: string; html: string }> {
  const { subject, react } = whatsappClientReceipt(params);
  return { subject, html: await render(react) };
}

/** Remet au client WhatsApp son reçu de paiement : le PDF part en pièce jointe. */
export async function sendWhatsappClientReceipt(params: {
  to: string;
  firstName: string;
  serviceName: string;
  amountPaid: number;
  receiptNumber: string;
  pdf: Buffer;
}) {
  const { subject, react } = whatsappClientReceipt(params);
  await sendEmail({
    to: { email: params.to, name: params.firstName },
    subject,
    react,
    template: "whatsapp-client-receipt",
    attachments: [
      { filename: `Recu-${params.receiptNumber}.pdf`, content: params.pdf },
    ],
  });
}

/** Remet une attestation de participation : le PDF part en pièce jointe. */
export async function sendAttestationEmail(params: {
  to: string;
  clientName: string;
  formation: string;
  code: string;
  verifyUrl: string;
  pdf: Buffer;
}) {
  await sendEmail({
    to: { email: params.to, name: params.clientName },
    subject: `Votre attestation de participation — ${params.formation}`,
    react: AttestationDeliveryEmail({
      clientName: params.clientName,
      formation: params.formation,
      code: params.code,
      verifyUrl: params.verifyUrl,
    }),
    template: "attestation",
    attachments: [
      { filename: `Attestation-${params.code}.pdf`, content: params.pdf },
    ],
  });
}

/* ----------------------------- Devis et contact ----------------------------- */

export async function sendDevisReceived(params: {
  clientEmail: string;
  clientName: string;
  clientPhone: string;
  serviceName: string;
  message: string;
  budget?: string;
}) {
  await Promise.all([
    sendEmail({
      to: { email: params.clientEmail, name: params.clientName },
      subject: `Demande de devis reçue — ${params.serviceName}`,
      react: DevisReceivedClientEmail(params),
      template: "devis-received-client",
    }),
    sendEmail({
      to: adminRecipients(),
      subject: `Nouveau devis — ${params.serviceName}`,
      react: DevisReceivedAdminEmail({
        ...params,
        clientEmail: params.clientEmail,
      }),
      template: "devis-received-admin",
      replyTo: { email: params.clientEmail, name: params.clientName },
    }),
  ]);
}

export async function sendContactMessage(params: {
  name: string;
  email: string;
  phone?: string | null;
  message: string;
}) {
  await Promise.all([
    sendEmail({
      to: { email: params.email, name: params.name },
      subject: "Nous avons bien reçu votre message",
      react: ContactReceivedClientEmail({ clientName: params.name }),
      template: "contact-received-client",
    }),
    sendEmail({
      to: adminRecipients(),
      subject: `Nouveau message de ${params.name}`,
      react: ContactMessageAdminEmail({
        ...params,
        adminUrl: `${SITE.url}/admin/messages`,
      }),
      template: "contact-message-admin",
      replyTo: { email: params.email, name: params.name },
    }),
  ]);
}

/** Réponse rédigée par l'équipe (devis, message de contact). */
export async function sendAdminReply(params: {
  to: Recipient;
  subject: string;
  body: string;
  template: string;
}) {
  await sendEmail({
    to: params.to,
    subject: params.subject,
    react: AdminReplyEmail({ heading: params.subject, body: params.body }),
    template: params.template,
  });
}

/* ------------------------------- Connexion ------------------------------- */

/** Lien de connexion, de confirmation ou de réinitialisation (Brevo). */
export async function sendAuthLink(params: {
  kind: AuthLinkKind;
  to: Recipient;
  url: string;
}) {
  const subject = {
    signup: "Confirmez votre adresse email — Référence Informatique",
    magiclink: "Votre lien de connexion — Référence Informatique",
    recovery: "Réinitialiser votre mot de passe — Référence Informatique",
  }[params.kind];
  await sendEmail({
    to: params.to,
    subject,
    react: AuthLinkEmail({
      kind: params.kind,
      url: params.url,
      name: params.to.name,
    }),
    template: `auth-${params.kind}`,
    // Une réponse à ce message arrive dans la boîte de l'équipe.
    replyTo: ADMIN_REPLY_TO,
  });
}
