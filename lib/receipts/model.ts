/**
 * Reçu de paiement : le modèle de données est PUR (aucune base, aucun réseau) pour
 * rester testable. Il refuse toute commande qui n'est pas payée : jamais de reçu pour
 * un paiement en attente, échoué, annulé ou remboursé.
 */

export const RECEIPT_NUMBER_REGEX = /^REC-\d{4}-\d{6}$/;

export function isReceiptNumber(value: string): boolean {
  return RECEIPT_NUMBER_REGEX.test(value);
}

export function formatReceiptNumber(year: number, sequence: number): string {
  return `REC-${year}-${String(sequence).padStart(6, "0")}`;
}

export type ReceiptCompany = {
  name: string;
  legalForm: string | null;
  address: string | null;
  email: string | null;
  phone: string;
  website: string;
  /** Immatriculation (RCCM) et identifiant fiscal (IFU) : seulement s'ils sont saisis dans Paramètres. */
  registration: string | null;
  taxId: string | null;
};

export type ReceiptLine = {
  label: string;
  quantity: number;
  unitPrice: number;
  total: number;
};

export type ReceiptData = {
  number: string;
  /** Référence courte de la commande, celle que voit le client. */
  orderRef: string;
  /** Libellé de la référence sur le PDF (« Commande » par défaut ; « Service » pour un client WhatsApp). */
  refLabel?: string;
  paidAt: Date;
  client: { name: string; email: string | null; phone: string | null };
  lines: ReceiptLine[];
  total: number;
  paymentMethod: string;
  paymentRef: string | null;
  company: ReceiptCompany;
};

export type ReceiptOrderInput = {
  id: string;
  status: "EN_ATTENTE" | "PAYE" | "ECHOUE" | "ANNULE" | "REMBOURSE";
  amount: number;
  quantity: number;
  unitPrice: number | null;
  paidAt: Date | null;
  paymentProvider: "SASPAY" | "WHATSAPP_MANUAL";
  product: { name: string } | null;
  service: { name: string } | null;
  profile: { name: string; email: string | null; phone: string | null };
  payments: { provider: string; providerRef: string }[];
};

export type ReceiptLegalInput = {
  companyName: string;
  legalForm: string;
  address: string;
  contactEmail: string;
  registration: string;
  taxId: string;
};

export type ReceiptRefusal = "not_paid" | "refunded";

/** Une commande donne droit à un reçu si, et seulement si, elle est payée. */
export function receiptEligibility(
  status: ReceiptOrderInput["status"],
): { ok: true } | { ok: false; reason: ReceiptRefusal } {
  if (status === "PAYE") return { ok: true };
  if (status === "REMBOURSE") return { ok: false, reason: "refunded" };
  return { ok: false, reason: "not_paid" };
}

export function paymentMethodLabel(
  provider: ReceiptOrderInput["paymentProvider"],
): string {
  return provider === "SASPAY"
    ? "Paiement en ligne (Mobile Money ou carte bancaire)"
    : "Paiement direct (Mobile Money, espèces ou virement)";
}

/**
 * Référence de la transaction chez le prestataire de paiement. Les paiements
 * confirmés à la main portent une référence interne (« manual:… ») : elle n'est
 * jamais affichée.
 */
export function visiblePaymentRef(
  payments: ReceiptOrderInput["payments"],
): string | null {
  const online = payments.find(
    (payment) =>
      payment.provider === "SASPAY" &&
      !payment.providerRef.startsWith("manual:"),
  );
  return online?.providerRef ?? null;
}

export function buildReceiptData(params: {
  number: string;
  order: ReceiptOrderInput;
  legal: ReceiptLegalInput;
  siteName: string;
  phone: string;
  website: string;
}): ReceiptData {
  const { order, legal } = params;
  if (!receiptEligibility(order.status).ok || !order.paidAt) {
    throw new Error("Cette commande n'est pas payée : pas de reçu.");
  }
  const unitPrice =
    order.unitPrice ?? Math.round(order.amount / Math.max(1, order.quantity));
  return {
    number: params.number,
    orderRef: order.id.slice(0, 8).toUpperCase(),
    paidAt: order.paidAt,
    client: {
      name: order.profile.name,
      email: order.profile.email,
      phone: order.profile.phone,
    },
    lines: [
      {
        label: order.product?.name ?? order.service?.name ?? "Commande",
        quantity: order.quantity,
        unitPrice,
        total: order.amount,
      },
    ],
    total: order.amount,
    paymentMethod: paymentMethodLabel(order.paymentProvider),
    paymentRef: visiblePaymentRef(order.payments),
    company: buildReceiptCompany(legal, params),
  };
}

/** Identité de l'entreprise imprimée sur tout reçu (RCCM et IFU seulement s'ils sont saisis dans Paramètres). */
export function buildReceiptCompany(
  legal: ReceiptLegalInput,
  site: { siteName: string; phone: string; website: string },
): ReceiptCompany {
  return {
    name: legal.companyName || site.siteName,
    legalForm: legal.legalForm || null,
    address: legal.address || null,
    email: legal.contactEmail || null,
    phone: site.phone,
    website: site.website,
    registration: legal.registration || null,
    taxId: legal.taxId || null,
  };
}

/** Qui peut lire le reçu d'une commande : l'administrateur, ou le client propriétaire. */
export function canViewReceipt(
  viewer: { role: "CLIENT" | "ADMIN" | "ASSISTANT"; profileId: string },
  order: { profileId: string },
): boolean {
  if (viewer.role === "ADMIN") return true;
  return viewer.profileId === order.profileId;
}
