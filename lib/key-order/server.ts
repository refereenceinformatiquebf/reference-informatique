import "server-only";
import { prisma } from "@/lib/prisma/client";
import type { Profile } from "@/lib/generated/prisma/client";
import { ensureAccount } from "@/lib/checkout/buyer";
import { newAccessToken } from "@/lib/checkout/access";
import {
  isPlaceholderEmail,
  placeholderEmail,
} from "@/lib/checkout/placeholder-email";
import { addOrderEvent } from "@/lib/orders";
import { countryFromPhone } from "@/lib/phone";
import { modeLabel, orderNote, wishLabel, type KeyOrderInput } from "./rules";

type Db = Pick<typeof prisma, "order" | "orderEvent">;

/** Signaux pour l'API Conversions Meta, captés au moment de la commande (voir lib/meta-capi.ts). */
export type KeyOrderSignals = {
  clientIp: string | null;
  userAgent: string | null;
  fbp: string | null;
  fbc: string | null;
};

const ACTOR = "Formulaire de la page de vente";

/**
 * Enregistre la commande de la clé, en attente de paiement :
 *  - paiement À LA LIVRAISON (Ouagadougou seulement) : commande « WhatsApp » ; l'équipe confirme, livre,
 *    encaisse puis valide le paiement dans l'administration ;
 *  - paiement EN LIGNE : commande « boutique » ; l'action ouvre ensuite la page de paiement SasPay, et le
 *    paiement confirmé déclenche l'e-mail à l'équipe (lib/orders.ts, notifyPaymentConfirmed).
 *
 * Le montant est TOUJOURS calculé ici : prix du catalogue × quantité, jamais lu du formulaire. Un client
 * qui renvoie le formulaire (double clic, nouvelle tentative, changement de mode de paiement) ne crée pas
 * de doublon : sa commande en attente est mise à jour. Le jour voulu, le mode et, le cas échéant, la
 * personne qui reçoit la clé s'écrivent dans la note ; le téléphone de livraison est alors le sien.
 * `staleSessionId` : une page de paiement encore ouverte à fermer, si le client est passé au paiement à la
 * livraison.
 */
export async function saveKeyOrder(params: {
  profileId: string;
  productId: string;
  unitPrice: number;
  input: KeyOrderInput;
  signals: KeyOrderSignals;
  db?: Db;
}): Promise<{
  orderId: string;
  amount: number;
  isNew: boolean;
  staleSessionId: string | null;
}> {
  const { profileId, productId, unitPrice, input, signals } = params;
  const db = params.db ?? prisma;
  const amount = unitPrice * input.quantity;
  const online = input.payment === "online";
  const channel = online ? ("BOUTIQUE" as const) : ("WHATSAPP" as const);
  const paymentProvider = online
    ? ("SASPAY" as const)
    : ("WHATSAPP_MANUAL" as const);
  const shipping = {
    shippingCity: input.city,
    shippingAddress: input.address,
    shippingPhone: input.recipient?.phone ?? input.phone,
  };
  const note = orderNote(input);
  const summary = `${modeLabel(input)}. Livraison souhaitée ${wishLabel(input.wish)}.`;
  const events = db as Parameters<typeof addOrderEvent>[4];

  const pending = await db.order.findFirst({
    where: { profileId, productId, status: "EN_ATTENTE" },
  });
  if (pending) {
    await db.order.update({
      where: { id: pending.id },
      data: {
        amount,
        unitPrice,
        quantity: input.quantity,
        channel,
        paymentProvider,
        ...shipping,
        internalNote: note,
        ...signals,
      },
    });
    await addOrderEvent(
      pending.id,
      "UPDATED",
      `Commande mise à jour depuis la page de vente de la clé. ${summary}`,
      ACTOR,
      events,
    );
    return {
      orderId: pending.id,
      amount,
      isNew: false,
      staleSessionId: online ? null : pending.providerSessionId,
    };
  }

  const order = await db.order.create({
    data: {
      profileId,
      productId,
      amount,
      unitPrice,
      quantity: input.quantity,
      channel,
      paymentProvider,
      status: "EN_ATTENTE",
      accessToken: newAccessToken(),
      ...shipping,
      internalNote: note,
      ...signals,
    },
  });
  await addOrderEvent(
    order.id,
    "CREATED",
    `Commande créée depuis la page de vente de la clé (formulaire). ${summary}`,
    ACTOR,
    events,
  );
  return { orderId: order.id, amount, isNew: true, staleSessionId: null };
}

/**
 * Le compte du client. Avec une adresse e-mail : le compte de cette adresse (retrouvé ou créé). Sans
 * adresse : un compte technique propre à son numéro (lib/checkout/placeholder-email.ts), dont l'adresse
 * n'est JAMAIS écrite sur le profil ni utilisée pour envoyer quoi que ce soit.
 *
 * Le numéro de l'ACHETEUR (jamais celui du proche qui reçoit) devient le numéro de contact du profil :
 * c'est lui que l'équipe et l'assistant écrivent sur WhatsApp (relances, rapport). Sans cela, un ancien
 * client qui commande avec un autre numéro serait relancé sur l'ancien.
 */
export async function resolveKeyClient(
  input: KeyOrderInput,
  deps: {
    ensure?: typeof ensureAccount;
    db?: Pick<typeof prisma, "profile">;
  } = {},
): Promise<{ profile: Profile; email: string | null }> {
  const ensure = deps.ensure ?? ensureAccount;
  const db = deps.db ?? prisma;
  const name = `${input.firstName} ${input.lastName}`;
  const phone = input.phone;
  const { profile } = await ensure({
    email: input.email ?? placeholderEmail(phone.replace(/\D/g, "")),
    name,
    phone,
  });

  const data: {
    name?: string;
    phone?: string;
    country?: string;
    email?: null;
  } = {};
  if (profile.phone !== phone) data.phone = phone;
  if (!profile.country) {
    data.country = countryFromPhone(phone) ?? "Burkina Faso";
  }
  // Un compte créé par simple adresse porte la partie locale de celle-ci comme « nom » :
  // on le remplace par le vrai nom, sans jamais écraser un nom déjà saisi.
  if (profile.email && profile.name === profile.email.split("@")[0]) {
    data.name = name;
  }
  // Compte technique : le profil ne montre aucune adresse (administration, exports, relances).
  if (isPlaceholderEmail(profile.email)) data.email = null;

  const saved =
    Object.keys(data).length > 0
      ? await db.profile.update({ where: { id: profile.id }, data })
      : profile;
  return { profile: saved, email: input.email };
}
