"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma/client";
import { audit } from "@/lib/admin/audit";
import { done, fail, type ActionResult } from "@/lib/admin/action";
import { livePorts } from "@/lib/availability/live";
import {
  announce,
  handBack,
  type Assistant,
} from "@/lib/availability/report-flow";
import { pauseAssistant, resumeAssistant } from "@/lib/availability/server";
import { MAX_REASON_LENGTH, untilLabel } from "@/lib/availability/rules";

const UUID = /^[0-9a-f-]{36}$/i;

async function findAssistant(formData: FormData): Promise<Assistant | null> {
  const id = String(formData.get("assistantId") ?? "");
  if (!UUID.test(id)) return null;
  const profile = await prisma.profile.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, role: true },
  });
  if (!profile || profile.role !== "ASSISTANT") return null;
  return { id: profile.id, name: profile.name, email: profile.email ?? "" };
}

function refresh() {
  revalidatePath("/admin", "layout");
  revalidatePath("/assistant", "layout");
}

/** Le propriétaire met un assistant en pause : les commandes à relancer lui arrivent. */
export async function pauseAssistantAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const assistant = await findAssistant(formData);
  if (!assistant) return fail("Assistant introuvable.");
  const reason =
    String(formData.get("reason") ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_REASON_LENGTH) || null;
  const result = await pauseAssistant(assistant.id, {
    until: String(formData.get("until") ?? ""),
    reason,
  });
  if (!result.ok) return fail(result.message);

  const until = untilLabel(result.absence.end);
  await audit(
    admin,
    "assistant.paused",
    "assistant_absence",
    result.absence.id,
    `${assistant.name} mis en pause ${until}`,
  );
  try {
    // Le résumé de ce qui attend part tout de suite au propriétaire.
    await announce(livePorts, "paused", assistant, result.absence);
  } catch (error) {
    console.error("[disponibilite] résumé de pause non envoyé :", error);
  }
  refresh();
  return done(
    `${assistant.name} est en pause ${until}. Les commandes à relancer vous arrivent.`,
  );
}

/** Le propriétaire réactive un assistant : les commandes à relancer lui reviennent. */
export async function resumeAssistantAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const assistant = await findAssistant(formData);
  if (!assistant) return fail("Assistant introuvable.");
  const result = await resumeAssistant(assistant.id);
  if (!result.ok) return fail(result.message);

  await audit(
    admin,
    "assistant.resumed",
    "profile",
    assistant.id,
    `${assistant.name} réactivé`,
  );
  try {
    await handBack(livePorts, assistant, (await livePorts.batch()).waiting);
  } catch (error) {
    console.error("[disponibilite] liste de reprise non envoyée :", error);
  }
  refresh();
  return done(`${assistant.name} reçoit de nouveau les commandes à relancer.`);
}
