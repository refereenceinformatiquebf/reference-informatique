/**
 * Reçu de paiement d'un client WhatsApp : le modèle est PUR (aucune base, aucun réseau). Même
 * document PDF que les reçus de commande (lib/receipts/pdf.ts) et même numérotation REC-AAAA-NNNNNN
 * (séquence `receipt_number_seq`) : un numéro n'est jamais utilisé deux fois, commande ou client
 * WhatsApp. Décision D9 de PROMPTS-CLIENTS-WHATSAPP.md.
 */
import {
  buildReceiptCompany,
  paymentMethodLabel,
  type ReceiptData,
  type ReceiptLegalInput,
} from "@/lib/receipts/model";
import {
  clientRef,
  fullName,
  receiptEligibility,
  type ClientView,
} from "./rules";

export function buildClientReceiptData(params: {
  number: string;
  client: ClientView;
  legal: ReceiptLegalInput;
  siteName: string;
  phone: string;
  website: string;
}): ReceiptData {
  const { client } = params;
  const eligibility = receiptEligibility(client);
  if (!eligibility.ok || !client.amountPaid) {
    throw new Error("Cette fiche n'a pas de montant payé : pas de reçu.");
  }
  return {
    number: params.number,
    orderRef: `WA-${clientRef(client.id)}`,
    refLabel: "Service",
    paidAt: client.servedOn,
    client: {
      name: fullName(client),
      email: client.email,
      phone: client.phone,
    },
    lines: [
      {
        label: client.serviceName,
        quantity: 1,
        unitPrice: client.amountPaid,
        total: client.amountPaid,
      },
    ],
    total: client.amountPaid,
    // Payé directement à l'équipe via WhatsApp : même libellé que les paiements confirmés à la main.
    paymentMethod: paymentMethodLabel("WHATSAPP_MANUAL"),
    paymentRef: null,
    company: buildReceiptCompany(params.legal, params),
  };
}
