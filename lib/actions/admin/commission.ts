"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/dal";
import { audit } from "@/lib/admin/audit";
import { done, fail, type ActionResult } from "@/lib/admin/action";
import { parsePercent, percentLabel } from "@/lib/assistant/commission";
import {
  recordPayout,
  setCommissionRate,
  voidPayout,
} from "@/lib/assistant/commission-server";

const UUID = /^[0-9a-f-]{36}$/i;

function refresh(assistantId?: string) {
  revalidatePath("/admin/equipe");
  if (assistantId) {
    revalidatePath(`/admin/equipe/${assistantId}`);
    revalidatePath(`/admin/equipe/${assistantId}/commission`);
  }
  revalidatePath("/assistant", "layout");
}

const text = (formData: FormData, key: string) =>
  String(formData.get(key) ?? "");

/**
 * Fixe le taux de commission d'un assistant à partir d'une date. Un nouveau taux AJOUTE une étape
 * (le passé n'est jamais réécrit) ; réservé à l'administrateur, journalisé.
 */
export async function setRateAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const assistantId = text(formData, "assistantId");
  if (!UUID.test(assistantId)) return fail("Assistant introuvable.");
  const rateBp = parsePercent(text(formData, "percent"));
  if (rateBp === null)
    return fail("Indiquez un taux entre 0 et 100 % (par exemple 40).");
  const effectiveFrom = text(formData, "effectiveFrom");
  const result = await setCommissionRate(
    admin,
    assistantId,
    rateBp,
    effectiveFrom,
  );
  if (!result.ok) return fail(result.message);
  await audit(
    admin,
    "commission.rate",
    "assistant",
    assistantId,
    `Taux ${percentLabel(rateBp)} à partir du ${effectiveFrom}`,
  );
  refresh(assistantId);
  return done(
    `Taux de ${percentLabel(rateBp)} enregistré à partir du ${effectiveFrom}.`,
  );
}

/** Enregistre un versement de commission (réservé à l'administrateur, journalisé). */
export async function recordPayoutAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const assistantId = text(formData, "assistantId");
  if (!UUID.test(assistantId)) return fail("Assistant introuvable.");
  const amount = Number(
    text(formData, "amount").replace(/[\s .,]|f\s?cfa/gi, ""),
  );
  const today = new Date().toISOString().slice(0, 10);
  const result = await recordPayout(
    admin,
    assistantId,
    {
      amount,
      paidOn: text(formData, "paidOn"),
      method: text(formData, "method"),
      note: text(formData, "note"),
    },
    today,
  );
  if (!result.ok) return fail(result.message);
  await audit(
    admin,
    "commission.payout",
    "assistant",
    assistantId,
    `Versement de ${amount} F CFA (${text(formData, "method")})`,
  );
  refresh(assistantId);
  return done("Versement enregistré.");
}

/** Annule un versement (jamais supprimé) : motif obligatoire, journalisé. */
export async function voidPayoutAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const payoutId = text(formData, "payoutId");
  if (!UUID.test(payoutId)) return fail("Versement introuvable.");
  const result = await voidPayout(admin, payoutId, text(formData, "reason"));
  if (!result.ok) return fail(result.message);
  await audit(
    admin,
    "commission.payout_void",
    "assistant",
    result.assistantId,
    "Versement annulé",
  );
  refresh(result.assistantId);
  return done("Versement annulé.");
}
