"use server";

import { revalidatePath } from "next/cache";
import { requireAssistant } from "@/lib/auth/dal";
import { audit } from "@/lib/admin/audit";
import { done, fail, type ActionResult } from "@/lib/admin/action";
import { livePorts } from "@/lib/availability/live";
import { announce, type NoticeKind } from "@/lib/availability/report-flow";
import { declareAbsence, stopAbsence } from "@/lib/availability/server";
import {
  MAX_REASON_LENGTH,
  periodLabel,
  type Absence,
} from "@/lib/availability/rules";

const UUID = /^[0-9a-f-]{36}$/i;
const NOT_SENT =
  "L'e-mail au propriétaire n'est pas parti : prévenez-le aussi sur WhatsApp.";

/** Prévient le propriétaire. Un e-mail qui ne part pas n'annule jamais ce qui vient d'être enregistré. */
async function tellOwner(
  kind: NoticeKind,
  assistant: { id: string; name: string; email: string | null },
  absence: Absence,
): Promise<boolean> {
  try {
    await announce(
      livePorts,
      kind,
      { id: assistant.id, name: assistant.name, email: assistant.email ?? "" },
      absence,
    );
    return true;
  } catch (error) {
    console.error("[disponibilite] propriétaire non prévenu :", error);
    return false;
  }
}

function refresh() {
  revalidatePath("/assistant", "layout");
  // Le propriétaire voit l'absence sur son tableau de bord et dans l'écran Équipe.
  revalidatePath("/admin", "layout");
}

/** L'assistant se déclare indisponible, pour une journée ou une période. */
export async function declareAbsenceAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const assistant = await requireAssistant();
  const reason =
    String(formData.get("reason") ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_REASON_LENGTH) || null;
  const result = await declareAbsence(assistant.id, {
    start: String(formData.get("start") ?? ""),
    end: String(formData.get("end") ?? ""),
    reason,
  });
  if (!result.ok) return fail(result.message);

  const period = periodLabel(result.absence.start, result.absence.end);
  await audit(
    assistant,
    "assistant.absence_declared",
    "assistant_absence",
    result.absence.id,
    `Indisponible ${period}`,
  );
  const told = await tellOwner("declared", assistant, result.absence);
  refresh();
  return done(
    `Absence enregistrée ${period}. ${told ? "Le propriétaire est prévenu par e-mail." : NOT_SENT}`,
  );
}

/** « Je suis de retour » (absence en cours) ou « Annuler » (absence à venir). */
export async function stopAbsenceAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const assistant = await requireAssistant();
  const id = String(formData.get("absenceId") ?? "");
  if (!UUID.test(id)) return fail("Cette absence est introuvable.");
  // La couche de données filtre par assistant : l'absence d'un autre reste « introuvable ».
  const result = await stopAbsence(assistant.id, id);
  if (!result.ok) return fail(result.message);

  const returned = result.was === "en_cours";
  const period = periodLabel(result.absence.start, result.absence.end);
  await audit(
    assistant,
    returned ? "assistant.absence_ended" : "assistant.absence_cancelled",
    "assistant_absence",
    id,
    returned ? `Retour (absence prévue ${period})` : `Annulée : ${period}`,
  );
  const told = await tellOwner(
    returned ? "returned" : "cancelled",
    assistant,
    result.absence,
  );
  refresh();
  const message = returned
    ? "Bon retour ! Les commandes à relancer vous arrivent de nouveau."
    : "Absence annulée.";
  return done(told ? message : `${message} ${NOT_SENT}`);
}
