"use server";

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { isOrderableByLink } from "@/lib/catalog";
import { getProduct } from "@/lib/catalog/live";
import { ensureProductRow } from "@/lib/catalog/db-sync";
import { getVisitorCountry } from "@/lib/geo";
import { prisma } from "@/lib/prisma/client";
import { enforceRateLimit, RateLimitError } from "@/lib/rate-limit";
import { isHoneypotFilled } from "@/lib/honeypot";
import { runAfterResponse } from "@/lib/after-response";
import { sendOrderAlert } from "@/lib/email/send";
import { sendMetaInitiateCheckoutEvent } from "@/lib/meta-capi";
import { CheckoutError, openOnlinePayment } from "@/lib/checkout/pay";
import { cancelSaspaySession } from "@/lib/payments/saspay";
import { dayOf } from "@/lib/availability/rules";
import { countryFromPhone } from "@/lib/phone";
import {
  KEY_PATH,
  KEY_SLUG,
  keyOrderSchema,
  orderNote,
  type KeyOrderField,
  type KeyOrderInput,
} from "@/lib/key-order/rules";
import {
  resolveKeyClient,
  saveKeyOrder,
  type KeyOrderSignals,
} from "@/lib/key-order/server";

export type KeyOrderState =
  | {
      error?: string;
      fieldErrors?: Partial<Record<KeyOrderField, string[]>>;
    }
  | undefined;

const NOT_AVAILABLE =
  "La clé ne peut pas être commandée pour le moment. Écrivez-nous sur WhatsApp : nous vous répondons.";

const text = (formData: FormData, name: string) =>
  String(formData.get(name) ?? "");

/** Signaux pour l'API Conversions Meta : l'adresse IP, le navigateur et les identifiants du pixel. */
async function readSignals(): Promise<KeyOrderSignals> {
  const h = await headers();
  const c = await cookies();
  return {
    clientIp:
      h.get("x-real-ip") ??
      h.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      null,
    userAgent: h.get("user-agent"),
    fbp: c.get("_fbp")?.value ?? null,
    fbc: c.get("_fbc")?.value ?? null,
  };
}

/**
 * Commande de la clé depuis sa page de vente. Dans l'ordre : champ piège, vérification des champs
 * (rien n'est écrit tant qu'ils sont faux), produit commandable par son lien (de n'importe quel pays :
 * un proche à l'étranger commande pour quelqu'un au Burkina), limites de débit, commande, alerte à
 * l'équipe, puis :
 *  - paiement à la livraison (Ouagadougou, acheteur avec un numéro burkinabè) : page de remerciement ;
 *  - paiement en ligne (obligatoire ailleurs) : page de paiement SasPay, puis /commande/retour.
 * Le serveur redécide lui-même du mode de paiement : un client d'une autre ville ou à l'étranger ne peut
 * pas choisir le paiement à la livraison, même en forgeant la requête.
 */
export async function submitKeyOrderAction(
  _state: KeyOrderState,
  formData: FormData,
): Promise<KeyOrderState> {
  // Champ piège rempli = robot : on fait semblant, sans rien enregistrer.
  if (isHoneypotFilled(formData)) redirect(KEY_PATH);

  const parsed = keyOrderSchema(dayOf(new Date())).safeParse({
    firstName: text(formData, "firstName"),
    lastName: text(formData, "lastName"),
    phone: text(formData, "phone"),
    forWhom: text(formData, "forWhom") || undefined,
    recipientName: text(formData, "recipientName"),
    recipientPhone: text(formData, "recipientPhone"),
    city: text(formData, "city"),
    otherCity: text(formData, "otherCity"),
    address: text(formData, "address"),
    when: text(formData, "when") || "asap",
    date: text(formData, "date"),
    pay: text(formData, "pay") || undefined,
    quantity: text(formData, "quantity") || "1",
    email: text(formData, "email"),
  });
  if (!parsed.success) {
    return {
      fieldErrors: parsed.error.flatten().fieldErrors as Partial<
        Record<KeyOrderField, string[]>
      >,
    };
  }
  const input: KeyOrderInput = parsed.data;

  let target: string;
  try {
    const product = await getProduct(KEY_SLUG);
    const country = await getVisitorCountry();
    if (!product || !isOrderableByLink(product, country)) {
      return { error: NOT_AVAILABLE };
    }

    // Par adresse IP, puis par numéro : un numéro ne reçoit pas une avalanche de commandes.
    await enforceRateLimit("key-order", 8, 60 * 60);
    await enforceRateLimit("key-order-phone", 4, 60 * 60, input.phone);

    const productRow = await ensureProductRow(product.slug);
    if (!productRow) return { error: NOT_AVAILABLE };

    const { profile, email } = await resolveKeyClient(input);
    const signals = await readSignals();
    const saved = await saveKeyOrder({
      profileId: profile.id,
      productId: productRow.id,
      unitPrice: product.price,
      input,
      signals,
    });

    // L'équipe est prévenue tout de suite, quel que soit le mode de paiement (le client, lui,
    // n'attend personne). Le paiement en ligne, une fois confirmé, déclenche son propre e-mail.
    const phone = input.phone;
    const buyerCountry = countryFromPhone(phone);
    runAfterResponse(async () => {
      await Promise.allSettled([
        sendOrderAlert({
          event: "created",
          orderId: saved.orderId,
          clientName: `${input.firstName} ${input.lastName}`,
          clientPhone: phone,
          clientCountry:
            buyerCountry === "Autre" ? "Numéro étranger" : buyerCountry,
          clientEmail: email ?? undefined,
          productName: product.name,
          amount: saved.amount,
          quantity: input.quantity,
          channel: input.payment === "online" ? "BOUTIQUE" : "WHATSAPP",
          shipping: {
            city: input.city,
            address: input.address,
            phone: input.recipient?.phone ?? phone,
          },
          note: orderNote(input),
        }),
        sendMetaInitiateCheckoutEvent({
          eventId: `${saved.orderId}-initiate`,
          value: saved.amount,
          contentIds: [product.slug],
          email,
          phone,
          ...signals,
        }),
      ]);
    });

    if (input.payment === "delivery") {
      // Passé du paiement en ligne au paiement à la livraison : l'ancienne page de paiement se ferme.
      if (saved.staleSessionId) {
        await cancelSaspaySession(saved.staleSessionId).catch((error) =>
          console.error("[submitKeyOrder] ancienne session non fermée", error),
        );
      }
      target = `${KEY_PATH}/merci?commande=${saved.orderId}`;
    } else {
      const order = await prisma.order.findUniqueOrThrow({
        where: { id: saved.orderId },
      });
      const payment = await openOnlinePayment({
        order,
        profile,
        productName: product.name,
        visitorCountry: country,
      });
      // Déjà payée (paiement précédent confirmé en retard) : on ne fait jamais payer deux fois.
      target = payment.paid
        ? `/commande/retour?order=${saved.orderId}&deja=1`
        : payment.checkoutUrl;
    }
  } catch (error) {
    if (error instanceof RateLimitError) return { error: error.message };
    if (error instanceof CheckoutError) return { error: error.message };
    console.error("[submitKeyOrder]", error);
    return {
      error:
        "Nous n'avons pas pu enregistrer votre commande. Réessayez dans un instant, ou écrivez-nous sur WhatsApp : nous la prenons tout de suite.",
    };
  }

  // La redirection est faite HORS du try/catch : c'est une exception qu'il ne faut jamais avaler.
  redirect(target);
}
