import { productPath } from "@/lib/catalog/paths";
import type { DeliveryMode } from "@/lib/catalog/types";
import { SITE } from "@/lib/site";
import { isPlaceholderEmail } from "./placeholder-email";

/**
 * Message de relance d'une commande dont le paiement n'est pas finalisé, écrit
 * pour être envoyé par WhatsApp depuis l'administration (bouton du rapport
 * 9h/13h/19h, fiche commande, liste des commandes) : une seule rédaction, donc
 * le même texte complet partout.
 *
 * Le lien « Finaliser le paiement » est TOUJOURS la page publique de commande du
 * produit, jamais le lien personnel de suivi (lib/checkout/access.ts) : ce
 * dernier ouvre une session au nom de l'acheteur et ne doit partir que vers
 * son adresse email, jamais par WhatsApp.
 *
 * Le lien de la fiche du produit vient AVANT celui du paiement : WhatsApp
 * construit sa carte d'aperçu (affiche, titre) à partir du premier lien du
 * message, et c'est la fiche qui porte l'affiche du produit.
 */

export type ReminderMessageInput = {
  clientName: string;
  productName: string;
  quantity?: number;
  /** Fiche publique du produit (affiche, description) ; absente (service) : pas de lien. */
  productUrl?: string | null;
  /** Adresse où le client recevra son achat ; absente : on ne la cite pas. */
  clientEmail?: string | null;
  /** Page de commande du produit ; absente (commande WhatsApp, service) : pas de lien. */
  payUrl?: string | null;
  delivery?: DeliveryMode;
  /** Un paiement tenté puis échoué ne se formule pas comme un paiement jamais commencé. */
  status?: "EN_ATTENTE" | "ECHOUE";
  /** Clé réglée avec l'équipe (paiement à la livraison) : on confirme la livraison, on ne réclame pas un paiement. */
  confirmWithTeam?: boolean;
};

/** Espaces insécables du catalogue -> espaces ordinaires, plus sûrs dans un message. */
const plain = (text: string) => text.replace(/[  ]/g, " ").trim();

/** Fiche publique d'un produit, à son adresse officielle (courte ou sous /boutique). */
export function productPageUrl(productSlug: string): string {
  return `${SITE.url}${productPath(productSlug)}`;
}

/** Page publique de commande d'un produit (reprend la commande en attente du client). */
export function paymentPageUrl(productSlug: string): string {
  return `${SITE.url}/commande/${productSlug}`;
}

/** Ce que le client reçoit, et où, une fois le paiement confirmé. */
export function reminderDeliveryLine(
  delivery: DeliveryMode | undefined,
  email: string | null,
): string {
  const where = email
    ? ` sur votre adresse mail : ${email}`
    : " dès que le paiement est confirmé";
  switch (delivery) {
    case "licence-edn":
    case "licence-edn-mac":
      return `Votre pack vous sera envoyé${where}.`;
    case "cle-physique":
      return email
        ? `Votre clé USB vous est livrée gratuitement sous 24 à 48 h, et la confirmation vous est envoyée sur votre adresse mail : ${email}.`
        : "Votre clé USB vous est livrée gratuitement sous 24 à 48 h dès que le paiement est confirmé.";
    case "manuel":
      return email
        ? `Notre équipe vous contacte sur WhatsApp pour vous remettre votre accès, et la confirmation vous est envoyée sur votre adresse mail : ${email}.`
        : "Notre équipe vous contacte sur WhatsApp pour vous remettre votre accès dès que le paiement est confirmé.";
    default:
      return `Votre accès vous sera envoyé${where}.`;
  }
}

export function buildPaymentReminderMessage(
  input: ReminderMessageInput,
): string {
  const name = plain(input.clientName);
  const product = plain(input.productName);
  const quantity = input.quantity && input.quantity > 1 ? input.quantity : 1;
  const label = quantity > 1 ? `${quantity} × ${product}` : product;
  const email = input.clientEmail?.trim() || null;

  const lines = [
    name ? `Bonjour ${name},` : "Bonjour,",
    "",
    `Nous avons bien reçu votre commande du produit : ${label}.`,
    "",
  ];
  if (input.productUrl) {
    lines.push(`Voir la fiche du produit : ${input.productUrl}`, "");
  }

  if (input.confirmWithTeam) {
    // Clé à payer à la livraison (ou avec l'équipe) : il ne manque pas un paiement oublié, mais une confirmation.
    lines.push(
      "Votre commande est bien enregistrée. Il nous reste à confirmer ensemble la livraison et le paiement.",
    );
  } else if (input.status === "ECHOUE") {
    lines.push(
      "Votre paiement n'a pas abouti. Votre commande est toujours prête : vous pouvez réessayer en un instant, au même prix.",
    );
  } else {
    lines.push(
      "Vous n'avez pas encore finalisé le paiement. Votre commande est prête, mais le paiement n'est pas encore terminé.",
    );
  }
  lines.push("");

  if (input.payUrl) {
    lines.push(`Finaliser le paiement : ${input.payUrl}`);
  } else if (input.confirmWithTeam) {
    lines.push(
      "Répondez simplement à ce message : nous confirmons ensemble l'adresse, le jour et le paiement.",
    );
  } else {
    lines.push(
      "Pour finaliser le paiement, répondez simplement à ce message : nous vous indiquons comment faire.",
    );
  }
  lines.push(
    "",
    reminderDeliveryLine(input.delivery, email),
    "",
    "Une difficulté pour payer ? Répondez à ce message, nous vous aidons tout de suite.",
    "",
    SITE.name,
  );
  return lines.join("\n");
}

type OrderLike = {
  status: string;
  channel: string;
  quantity: number;
  profile: { name: string; email: string | null };
  product: { name: string; slug: string } | null;
  service?: { name: string } | null;
};

/**
 * Message de relance d'une commande telle que lue en base. `email` est
 * l'adresse déjà résolue (profil, sinon compte) ; `delivery` vient du catalogue.
 * Une commande réglée par WhatsApp n'a pas de lien : le client paie avec nous.
 */
export function reminderMessageForOrder(
  order: OrderLike,
  context: { email?: string | null; delivery?: DeliveryMode },
): string {
  const payable = order.product !== null && order.channel === "BOUTIQUE";
  return buildPaymentReminderMessage({
    clientName: order.profile.name,
    productName: order.product?.name ?? order.service?.name ?? "votre commande",
    quantity: order.quantity,
    productUrl: order.product ? productPageUrl(order.product.slug) : null,
    clientEmail: isPlaceholderEmail(order.profile.email)
      ? null
      : (context.email ?? order.profile.email),
    payUrl:
      payable && order.product ? paymentPageUrl(order.product.slug) : null,
    delivery: context.delivery,
    status: order.status === "ECHOUE" ? "ECHOUE" : "EN_ATTENTE",
    confirmWithTeam:
      context.delivery === "cle-physique" && order.channel === "WHATSAPP",
  });
}
