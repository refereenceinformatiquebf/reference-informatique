"use server";

import { revalidatePath } from "next/cache";
import { requireAssistant } from "@/lib/auth/dal";
import { actorLabel, audit } from "@/lib/admin/audit";
import { done, fail, type ActionResult } from "@/lib/admin/action";
import { markOrderPaid } from "@/lib/orders";
import { cancelSaspaySession } from "@/lib/payments/saspay";
import { syncSaspayOrder } from "@/lib/payments/saspay-sync";
import { payableOrder } from "@/lib/assistant/follow-up-order";

/**
 * Seule action de l'assistant qui touche à un paiement, volontairement seule dans son fichier : les
 * actions de relance (orders.ts) restent sans aucun moyen de valider un paiement, un test le verrouille.
 */

const text = (formData: FormData, name: string) =>
  String(formData.get(name) ?? "");

function refresh(orderId: string) {
  revalidatePath("/assistant", "layout");
  // Le propriétaire voit l'activité dans son administration.
  revalidatePath("/admin/equipe");
  revalidatePath("/admin");
  revalidatePath("/admin/commandes");
  revalidatePath(`/admin/commandes/${orderId}`);
}

/**
 * « Le client a payé » : l'assistant note qu'un client a réglé (Mobile Money direct, espèces…)
 * alors que la commande est restée « en attente ». Y compris pour une commande qu'il a créée
 * lui-même : quand le client paie avec lui, c'est lui qui valide (décision du propriétaire).
 *
 * Garde-fous : une commande qu'il a créée, ou une de sa liste « À relancer », encore impayée ;
 * SasPay est interrogé d'abord (si le client a en réalité payé en ligne, aucune validation manuelle) ;
 * la session de paiement encore ouverte est annulée (le client ne peut pas payer deux fois) ; un
 * motif est obligatoire. Le propriétaire reste informé de tout : il reçoit l'alerte « commande
 * payée », et l'historique de la commande comme le journal d'audit gardent le nom de l'assistant et
 * le motif (ces ventes comptent dans sa commission).
 */
export async function markClientPaidAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const assistant = await requireAssistant();
  const order = await payableOrder(text(formData, "orderId"), assistant.id);
  if (!order) {
    return fail(
      "Cette commande ne peut plus être validée (déjà payée, annulée, ou absente de votre liste).",
    );
  }
  const reason = text(formData, "reason").replace(/\s+/g, " ").trim();
  if (reason.length < 3) {
    return fail(
      "Indiquez comment le client a payé (par exemple : Wave, référence 1234).",
    );
  }

  if (order.paymentProvider === "SASPAY" && order.providerSessionId) {
    try {
      if (await syncSaspayOrder(order)) {
        refresh(order.id);
        return done(
          "SasPay confirme déjà le paiement : la commande est réglée et le client est prévenu.",
        );
      }
    } catch {
      return fail(
        "SasPay ne répond pas : impossible de vérifier le paiement pour l'instant. Réessayez dans un instant.",
      );
    }
    await cancelSaspaySession(order.providerSessionId);
  }

  const label = actorLabel(assistant);
  const result = await markOrderPaid({
    orderId: order.id,
    provider: "WHATSAPP_MANUAL",
    providerRef: `manual:${order.id}`,
    amount: order.amount,
    rawStatus: "validated_by_assistant",
    actorLabel: label,
    eventMessage: `Paiement confirmé par l'assistant ${label} : ${reason.slice(0, 200)}`,
  });
  if (!result.ok) return fail("Validation impossible : commande introuvable.");

  await audit(
    assistant,
    "order.assistant_paid",
    "order",
    order.id,
    `Paiement confirmé par l'assistant : ${reason.slice(0, 200)}`,
  );
  refresh(order.id);
  return done("Paiement noté : accès activé, client prévenu.");
}
