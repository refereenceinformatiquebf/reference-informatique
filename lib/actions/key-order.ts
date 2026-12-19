"use server";

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { isProductAvailable } from "@/lib/catalog";
import { getProduct } from "@/lib/catalog/live";
import { ensureProductRow } from "@/lib/catalog/db-sync";
import { getVisitorCountry } from "@/lib/geo";
import { enforceRateLimit, RateLimitError } from "@/lib/rate-limit";
import { isHoneypotFilled } from "@/lib/honeypot";
import { runAfterResponse } from "@/lib/after-response";
import { sendOrderAlert } from "@/lib/email/send";
import { sendMetaInitiateCheckoutEvent } from "@/lib/meta-capi";
import { dayOf } from "@/lib/availability/rules";
import {
  KEY_PATH,
  KEY_SLUG,
  burkinaPhone,
  keyOrderSchema,
  wishNote,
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
  "Cette offre est réservée aux livraisons au Burkina Faso. Écrivez-nous sur WhatsApp si vous avez une question.";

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
 * (rien n'est écrit tant qu'ils sont faux), pays du visiteur (refait ICI, côté serveur : une requête
 * forgée depuis l'étranger est refusée), limites de débit, commande, alerte à l'équipe.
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
    city: text(formData, "city"),
    otherCity: text(formData, "otherCity"),
    address: text(formData, "address"),
    when: text(formData, "when") || "asap",
    date: text(formData, "date"),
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
    if (!product || !isProductAvailable(product, await getVisitorCountry())) {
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

    // L'équipe est prévenue tout de suite (le client, lui, n'attend personne).
    const phone = burkinaPhone(input.phone);
    runAfterResponse(async () => {
      await Promise.allSettled([
        sendOrderAlert({
          event: "created",
          orderId: saved.orderId,
          clientName: `${input.firstName} ${input.lastName}`,
          clientPhone: phone,
          clientCountry: "Burkina Faso",
          clientEmail: email ?? undefined,
          productName: product.name,
          amount: saved.amount,
          quantity: input.quantity,
          channel: "WHATSAPP",
          shipping: {
            city: input.city,
            address: input.address,
            phone,
          },
          note: wishNote(input.wish),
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

    target = `${KEY_PATH}/merci?commande=${saved.orderId}`;
  } catch (error) {
    if (error instanceof RateLimitError) return { error: error.message };
    console.error("[submitKeyOrder]", error);
    return {
      error:
        "Nous n'avons pas pu enregistrer votre commande. Réessayez dans un instant, ou écrivez-nous sur WhatsApp : nous la prenons tout de suite.",
    };
  }

  // La redirection est faite HORS du try/catch : c'est une exception qu'il ne faut jamais avaler.
  redirect(target);
}
