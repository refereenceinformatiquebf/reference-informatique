"use server";

import { revalidatePath } from "next/cache";
import { requireAssistant } from "@/lib/auth/dal";
import { actorLabel, audit } from "@/lib/admin/audit";
import { done, fail, type ActionResult } from "@/lib/admin/action";
import { markOrderPaid } from "@/lib/orders";
import { cancelSaspaySession } from "@/lib/payments/saspay";
import { syncSaspayOrder } from "@/lib/payments/saspay-sync";
import { followUpOrder } from "@/lib/assistant/follow-up-order";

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
 * « Le client a payé » : l'assistant note qu'un client de sa liste a réglé (Mobile Money direct,
 * espèces…) alors que la commande est restée « en attente ».
 *
 * Garde-fous : commande de SA liste seulement (même règle que les relances) ; SasPay est interrogé
 * d'abord (si le client a en réalité payé en ligne, aucune validation manuelle) ; la session de
 * paiement encore ouverte est annulée (le client ne peut pas payer deux fois) ; un motif est
 * obligatoire et reste dans l'historique de la commande, avec le nom de l'assistant. Une commande
 * créée PAR l'assistant lui-même reste validée par le propriétaire (sinon il validerait ses propres
 * ventes, sur lesquelles repose sa commission). Le propriétaire reçoit l'alerte « commande payée ».
 */
export async function markClientPaidAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const assistant = await requireAssistant();
  const order = await followUpOrder(text(formData, "orderId"));
  if (!order) return fail("Cette commande n'est plus à relancer.");
  if (order.createdById === assistant.id) {
    return fail(
      "Le propriétaire valide le paiement des commandes que vous avez créées vous-même.",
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
