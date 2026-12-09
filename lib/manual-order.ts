import "server-only";
import { prisma } from "@/lib/prisma/client";
import type { Profile } from "@/lib/generated/prisma/client";
import { getProduct } from "@/lib/catalog/live";
import { ensureProductRow } from "@/lib/catalog/db-sync";
import { ensureAccount, resolveBuyer } from "@/lib/checkout/buyer";
import { newAccessToken } from "@/lib/checkout/access";
import { addOrderEvent, markOrderPaid } from "@/lib/orders";
import { actorLabel } from "@/lib/admin/audit";
import { manualOrderPolicy, type StaffRole } from "@/lib/assistant/rules";
import { shippingSchema } from "@/lib/validations/order";

type Db = Pick<typeof prisma, "order" | "orderEvent">;

/** Compte du client : retrouvé ou créé (sans mot de passe), nom et téléphone complétés sans jamais écraser. */
async function resolveClientAccount(input: {
  email: string;
  buyer?: { name: string; phone: string };
}) {
  if (!input.buyer) return ensureAccount({ email: input.email });
  return resolveBuyer(
    { name: input.buyer.name, email: input.email, phone: input.buyer.phone },
    null,
  );
}

export type ManualOrderCreator = {
  id: string;
  email: string | null;
  name: string | null;
  role: StaffRole;
};

export type ManualOrderInput = {
  clientEmail: string;
  /**
   * Nom et téléphone du client (déjà validés par buyerSchema) : ils servent à créer son
   * compte, ou à compléter un compte qui n'a pas encore de nom ni de téléphone. Sans eux,
   * seul l'e-mail est utilisé (cas de l'administrateur).
   */
  buyer?: { name: string; phone: string };
  productSlug: string;
  quantity: number;
  /** Livraison, lue du formulaire (validée ici pour une clé USB). */
  shipping: { city: unknown; address: unknown; phone: unknown };
  reason: string;
  markPaid: boolean;
};

export type ManualOrderResult =
  | {
      ok: true;
      orderId: string;
      amount: number;
      productName: string;
      quantity: number;
      createdAccount: boolean;
      paid: boolean;
    }
  | { ok: false; message: string; errors?: Record<string, string[]> };

/**
 * Crée une commande manuelle pour un client (paiement reçu en direct, client mal
 * localisé, geste commercial). Le prix vient du catalogue ; la règle d'accès par pays
 * ne s'applique PAS ici : l'équipe décide, pour un client réel.
 *
 * Partagée par l'administrateur et l'assistant, avec la politique de chacun
 * (lib/assistant/rules.ts) :
 *  - l'assistant ne peut jamais valider un paiement (refus explicite) ;
 *  - la commande d'un assistant est « silencieuse » : marquée déjà signalée dans le
 *    rapport 9h/13h/19h du propriétaire, qui ne la verra donc pas dans ses e-mails.
 *
 * `db` et `resolveClient` sont injectables pour que les scripts de test s'exécutent
 * dans une transaction annulée, sans créer de compte.
 */
export async function createManualOrder(params: {
  creator: ManualOrderCreator;
  input: ManualOrderInput;
  db?: Db;
  resolveClient?: (input: {
    email: string;
    buyer?: { name: string; phone: string };
  }) => Promise<{ profile: Pick<Profile, "id">; createdAccount: boolean }>;
}): Promise<ManualOrderResult> {
  const { creator, input } = params;
  const db = params.db ?? prisma;
  const policy = manualOrderPolicy(creator.role);

  if (input.markPaid && !policy.canMarkPaid) {
    return {
      ok: false,
      message: "Seul l'administrateur peut valider un paiement.",
    };
  }

  const product = await getProduct(input.productSlug);
  if (!product) {
    return {
      ok: false,
      message: "Ce produit n'est pas (ou plus) au catalogue.",
      errors: { productSlug: ["Produit introuvable."] },
    };
  }

  const physical = product.delivery === "cle-physique";
  let shipping: { city: string; address: string; phone: string } | null = null;
  if (physical) {
    const parsed = shippingSchema.safeParse(input.shipping);
    if (!parsed.success) {
      return {
        ok: false,
        message: "L'adresse de livraison est obligatoire pour une clé USB.",
        errors: parsed.error.flatten().fieldErrors,
      };
    }
    shipping = parsed.data;
  }

  const productRow = await ensureProductRow(product.slug);
  if (!productRow) return { ok: false, message: "Produit indisponible." };

  // Aucun compte à créer d'avance : un client qui n'a jamais commandé reçoit un compte
  // sans mot de passe (il se connecte ensuite avec son seul e-mail).
  const resolve = params.resolveClient ?? resolveClientAccount;
  const { profile, createdAccount } = await resolve({
    email: input.clientEmail,
    buyer: input.buyer,
  });

  const quantity = physical ? input.quantity : 1;
  const label = actorLabel(creator);
  const order = await db.order.create({
    data: {
      profileId: profile.id,
      productId: productRow.id,
      amount: product.price * quantity,
      unitPrice: product.price,
      quantity,
      channel: "WHATSAPP",
      paymentProvider: "WHATSAPP_MANUAL",
      status: "EN_ATTENTE",
      manual: true,
      createdById: creator.id,
      accessToken: newAccessToken(),
      shippingCity: shipping?.city,
      shippingAddress: shipping?.address,
      shippingPhone: shipping?.phone,
      ...(policy.silent ? { adminDigestSentAt: new Date() } : {}),
    },
  });
  await addOrderEvent(
    order.id,
    "CREATED",
    `Commande créée par ${creator.role === "ASSISTANT" ? "l'assistant" : "l'équipe"}${input.reason ? ` : ${input.reason}` : "."}${createdAccount ? " Compte client créé (sans mot de passe)." : ""}`,
    label,
    db as Parameters<typeof addOrderEvent>[4],
  );

  let paid = false;
  if (input.markPaid) {
    await markOrderPaid({
      orderId: order.id,
      provider: "WHATSAPP_MANUAL",
      providerRef: `manual:${order.id}`,
      amount: order.amount,
      rawStatus: "validated_by_admin",
      actorLabel: label,
      eventMessage: `Paiement validé à la création${input.reason ? ` : ${input.reason}` : "."}`,
    });
    paid = true;
  }

  return {
    ok: true,
    orderId: order.id,
    amount: order.amount,
    productName: product.name,
    quantity,
    createdAccount,
    paid,
  };
}
