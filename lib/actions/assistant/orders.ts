"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma/client";
import { requireAssistant } from "@/lib/auth/dal";
import { actorLabel, audit } from "@/lib/admin/audit";
import { done, fail, type ActionResult } from "@/lib/admin/action";
import { addOrderEvent } from "@/lib/orders";
import { remindOrder } from "@/lib/checkout/reminders";
import { createManualOrder } from "@/lib/manual-order";
import {
  CHASE_EVENT_TYPE,
  chaseIsDuplicate,
  isFollowUpDue,
} from "@/lib/assistant/rules";
import { buyerSchema, MAX_KEY_QUANTITY } from "@/lib/validations/order";

export type AssistantOrderState =
  | {
      ok: boolean;
      message: string;
      /** Référence courte de la commande créée (affichée dans la liste). */
      reference?: string;
      errors?: Record<string, string[]>;
    }
  | undefined;

function refresh(orderId?: string) {
  revalidatePath("/assistant", "layout");
  // Le propriétaire voit l'activité dans son administration.
  revalidatePath("/admin/equipe");
  revalidatePath("/admin");
  if (orderId) revalidatePath(`/admin/commandes/${orderId}`);
}

const text = (formData: FormData, name: string) =>
  String(formData.get(name) ?? "");

/** La commande, seulement si elle est bien « à relancer » maintenant (même règle que la liste). */
async function followUpOrder(orderId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return null;
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      status: true,
      createdAt: true,
      events: {
        where: { type: CHASE_EVENT_TYPE },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
    },
  });
  if (!order || !isFollowUpDue(order, new Date())) return null;
  return order;
}

/** « J'ai relancé » : note la relance dans l'historique de la commande (visible du propriétaire). */
export async function markChasedAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const assistant = await requireAssistant();
  const order = await followUpOrder(text(formData, "orderId"));
  if (!order) return fail("Cette commande n'est plus à relancer.");

  if (chaseIsDuplicate(order.events[0]?.createdAt ?? null, new Date())) {
    return done("Relance déjà notée à l'instant.");
  }
  await addOrderEvent(
    order.id,
    CHASE_EVENT_TYPE,
    "Client relancé (WhatsApp ou appel) par l'assistant.",
    actorLabel(assistant),
  );
  refresh(order.id);
  return done("Relance notée.");
}

/**
 * Relance par e-mail (clients sans téléphone, ou en plus). Une seule fois par commande :
 * jamais si le client a déjà reçu la relance automatique ou une relance de l'équipe.
 */
export async function remindByEmailAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const assistant = await requireAssistant();
  const order = await followUpOrder(text(formData, "orderId"));
  if (!order) return fail("Cette commande n'est plus à relancer.");

  const full = await prisma.order.findUnique({
    where: { id: order.id },
    select: { paymentProvider: true },
  });
  if (full?.paymentProvider !== "SASPAY") {
    return fail(
      "Cette commande se règle avec nous : relancez le client par WhatsApp.",
    );
  }

  let outcome: Awaited<ReturnType<typeof remindOrder>>;
  try {
    outcome = await remindOrder(order.id, {
      actorLabel: actorLabel(assistant),
    });
  } catch {
    return fail("L'envoi a échoué. Réessayez dans un instant.");
  }
  if (outcome === "paid") {
    refresh(order.id);
    return done(
      "Bonne nouvelle : le client vient de payer, la commande est réglée.",
    );
  }
  if (outcome === "skipped_already_reminded")
    return fail("Ce client a déjà reçu une relance par e-mail.");
  if (outcome === "skipped_no_email")
    return fail("Ce client n'a pas d'adresse e-mail connue.");
  if (outcome === "skipped_other_order_paid")
    return fail("Ce client a déjà payé ce produit par une autre commande.");
  if (outcome !== "sent") return fail("Aucune relance n'a été envoyée.");

  await addOrderEvent(
    order.id,
    CHASE_EVENT_TYPE,
    "Client relancé par e-mail par l'assistant.",
    actorLabel(assistant),
  );
  refresh(order.id);
  return done("Relance envoyée par e-mail.");
}

const assistantOrderSchema = z.object({
  productSlug: z.string().min(1, { error: "Choisissez un produit." }),
  quantity: z.coerce.number().int().min(1).max(MAX_KEY_QUANTITY),
  reason: z.string().trim().max(300),
});

/**
 * Crée une commande manuelle EN ATTENTE DE PAIEMENT. L'assistant ne valide jamais un
 * paiement ; la commande ne notifie pas le propriétaire (voir lib/manual-order.ts).
 */
export async function createAssistantOrderAction(
  _state: AssistantOrderState,
  formData: FormData,
): Promise<AssistantOrderState> {
  const assistant = await requireAssistant();

  const buyer = buyerSchema.safeParse({
    name: formData.get("clientName"),
    email: formData.get("clientEmail"),
    phone: formData.get("clientPhone"),
  });
  const order = assistantOrderSchema.safeParse({
    productSlug: formData.get("productSlug"),
    quantity: formData.get("quantity") ?? 1,
    reason: formData.get("reason") ?? "",
  });
  const errors: Record<string, string[]> = {};
  if (!buyer.success) {
    const fields = buyer.error.flatten().fieldErrors;
    if (fields.name) errors.clientName = fields.name;
    if (fields.email) errors.clientEmail = fields.email;
    if (fields.phone) errors.clientPhone = fields.phone;
  } else if (!buyer.data.phone) {
    errors.clientPhone = [
      "Indiquez le téléphone du client : il sert à le relancer sur WhatsApp.",
    ];
  }
  if (!order.success) Object.assign(errors, order.error.flatten().fieldErrors);
  if (Object.keys(errors).length > 0 || !buyer.success || !order.success) {
    return { ok: false, message: "Vérifiez le formulaire.", errors };
  }

  const result = await createManualOrder({
    creator: {
      id: assistant.id,
      email: assistant.email,
      name: assistant.name,
      role: "ASSISTANT",
    },
    input: {
      clientEmail: buyer.data.email,
      buyer: { name: buyer.data.name, phone: buyer.data.phone },
      productSlug: order.data.productSlug,
      quantity: order.data.quantity,
      shipping: {
        city: formData.get("city"),
        address: formData.get("address"),
        phone: formData.get("shippingPhone"),
      },
      reason: order.data.reason,
      markPaid: false,
    },
  });
  if (!result.ok) {
    return { ok: false, message: result.message, errors: result.errors };
  }

  await audit(
    assistant,
    "order.create_manual_assistant",
    "order",
    result.orderId,
    `Commande manuelle (assistant) ${result.productName} × ${result.quantity}`,
  );
  refresh(result.orderId);
  return {
    ok: true,
    message: "Commande créée. Elle attend le paiement du client.",
    reference: result.orderId.slice(0, 8).toUpperCase(),
  };
}
