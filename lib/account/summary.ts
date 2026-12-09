/**
 * Aperçu de l'espace client : chiffres clés et « prochaine action » du client.
 * Pur (aucune base de données) : la page lui passe ce qu'elle a déjà chargé.
 */
import type { DeliveryMode } from "@/lib/catalog/types";
import type { OrderStatus, QuoteStatus } from "@/lib/generated/prisma/enums";

/** Une licence se retire sur sa page dédiée (clé, installeur, guide), pas dans le lecteur de formation. */
export function isLicenceDelivery(delivery: DeliveryMode | undefined) {
  return delivery === "licence-edn" || delivery === "licence-edn-mac";
}

/** Où mène la carte d'un achat dans l'espace client : la licence Mac a sa propre page. */
export function accessLink(delivery: DeliveryMode | undefined, slug: string) {
  if (delivery === "licence-edn") return `/espace-client/licences/${slug}`;
  if (delivery === "licence-edn-mac")
    return `/espace-client/licences-mac/${slug}`;
  return `/espace-client/formations/${slug}`;
}

export type SummaryAccess = {
  grantedAt: Date;
  isLicence: boolean;
  href: string;
  product: { name: string; slug: string };
};

export type SummaryOrder = {
  status: OrderStatus;
  createdAt: Date;
  product: { name: string; slug: string } | null;
};

export type SummaryQuote = { status: QuoteStatus };

/** Un devis est « en cours » tant que le client n'a pas de réponse définitive. */
const OPEN_QUOTE: ReadonlySet<QuoteStatus> = new Set([
  "NOUVEAU",
  "EN_DISCUSSION",
  "DEVIS_ENVOYE",
]);

export type AccountSummary = {
  ready: number;
  orders: number;
  pendingPayments: number;
  openQuotes: number;
};

export function summarizeAccount(data: {
  access: unknown[];
  orders: Pick<SummaryOrder, "status">[];
  quotes: SummaryQuote[];
}): AccountSummary {
  return {
    ready: data.access.length,
    orders: data.orders.length,
    pendingPayments: data.orders.filter(
      (order) => order.status === "EN_ATTENTE",
    ).length,
    openQuotes: data.quotes.filter((quote) => OPEN_QUOTE.has(quote.status))
      .length,
  };
}

export type NextAction =
  | {
      kind: "resume-payment";
      title: string;
      detail: string;
      href: string;
      label: string;
    }
  | {
      kind: "open-purchase";
      title: string;
      detail: string;
      href: string;
      label: string;
      isLicence: boolean;
    }
  | {
      kind: "discover";
      title: string;
      detail: string;
      href: string;
      label: string;
    };

/**
 * Une seule chose à proposer, par ordre d'urgence : finir un paiement commencé,
 * sinon rouvrir le dernier achat, sinon découvrir la boutique.
 */
export function nextAction(data: {
  access: SummaryAccess[];
  orders: SummaryOrder[];
}): NextAction {
  const pending = data.orders
    .filter((order) => order.status === "EN_ATTENTE" && order.product)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  if (pending?.product) {
    return {
      kind: "resume-payment",
      title: "Votre paiement n'est pas terminé",
      detail: pending.product.name,
      href: `/commande/${pending.product.slug}`,
      label: "Reprendre la commande",
    };
  }

  const latest = [...data.access].sort(
    (a, b) => b.grantedAt.getTime() - a.grantedAt.getTime(),
  )[0];
  if (latest) {
    return {
      kind: "open-purchase",
      title: latest.isLicence
        ? "Votre licence vous attend"
        : "Reprenez où vous en étiez",
      detail: latest.product.name,
      href: latest.href,
      label: latest.isLicence
        ? "Accéder à ma licence"
        : "Accéder à mon contenu",
      isLicence: latest.isLicence,
    };
  }

  return {
    kind: "discover",
    title: "Trouvez votre prochaine formation",
    detail: "Formations, livres, modèles et outils, payables par Mobile Money.",
    href: "/boutique",
    label: "Découvrir la boutique",
  };
}
