import "server-only";
import { prisma } from "@/lib/prisma/client";
import {
  checkPause,
  checkPeriod,
  dateOf,
  dayOf,
  phaseOf,
  type Absence,
} from "./rules";

/** Lecture et écriture des absences. Toute écriture est filtrée par l'assistant concerné. */

type Db = Pick<typeof prisma, "assistantAbsence">;

type Row = {
  id: string;
  assistantId: string;
  startDate: Date;
  endDate: Date;
  reason: string | null;
  byOwner: boolean;
  createdAt: Date;
  cancelledAt: Date | null;
  startNotifiedAt: Date | null;
  endNotifiedAt: Date | null;
};

function toAbsence({ startDate, endDate, ...row }: Row): Absence {
  return { ...row, start: dayOf(startDate), end: dayOf(endDate) };
}

export async function listAbsences(
  assistantIds: string[],
  db: Db = prisma,
): Promise<Absence[]> {
  if (assistantIds.length === 0) return [];
  const rows = await db.assistantAbsence.findMany({
    where: { assistantId: { in: assistantIds } },
    orderBy: { startDate: "desc" },
    take: 200,
  });
  return rows.map(toAbsence);
}

/**
 * Lecture TOLÉRANTE, pour l'affichage et le rapport : si elle échoue, la page s'affiche et le rapport
 * part vers l'assistant comme d'habitude.
 */
export async function listAbsencesSafe(
  assistantIds: string[],
  db: Db = prisma,
): Promise<Absence[]> {
  try {
    return await listAbsences(assistantIds, db);
  } catch (error) {
    console.error(
      "[disponibilite] lecture impossible :",
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}

export async function declareAbsence(
  assistantId: string,
  input: { start: string; end: string; reason: string | null },
  now: Date = new Date(),
  db: Db = prisma,
): Promise<{ ok: true; absence: Absence } | { ok: false; message: string }> {
  const existing = await listAbsences([assistantId], db);
  const check = checkPeriod(input, existing, dayOf(now));
  if (!check.ok) return check;
  const row = await db.assistantAbsence.create({
    data: {
      assistantId,
      startDate: dateOf(check.start),
      endDate: dateOf(check.end),
      reason: input.reason,
      createdAt: now,
    },
  });
  return { ok: true, absence: toAbsence(row) };
}

/** « Je suis de retour » (absence en cours) ou « Annuler » (absence à venir). */
export async function stopAbsence(
  assistantId: string,
  absenceId: string,
  now: Date = new Date(),
  db: Db = prisma,
): Promise<
  | { ok: true; absence: Absence; was: "en_cours" | "a_venir" }
  | { ok: false; message: string }
> {
  // Filtre par assistant DANS la requête : personne ne touche à l'absence d'un autre.
  const row = await db.assistantAbsence.findFirst({
    where: { id: absenceId, assistantId },
  });
  if (!row) return { ok: false, message: "Cette absence est introuvable." };
  const absence = toAbsence(row);
  if (absence.byOwner) {
    return {
      ok: false,
      message:
        "Cette pause a été décidée par le propriétaire : lui seul peut y mettre fin.",
    };
  }
  const was = phaseOf(absence, dayOf(now));
  if (was !== "en_cours" && was !== "a_venir") {
    return { ok: false, message: "Cette absence est déjà terminée." };
  }
  const { count } = await db.assistantAbsence.updateMany({
    where: { id: absenceId, assistantId, cancelledAt: null },
    // Le retour est annoncé tout de suite : le passage automatique n'a plus rien à dire.
    data: { cancelledAt: now, endNotifiedAt: now },
  });
  if (count === 0) {
    return { ok: false, message: "Cette absence est déjà terminée." };
  }
  return { ok: true, absence: { ...absence, cancelledAt: now }, was };
}

/** « Mettre en pause » (propriétaire). */
export async function pauseAssistant(
  assistantId: string,
  input: { until: string; reason: string | null },
  now: Date = new Date(),
  db: Db = prisma,
): Promise<{ ok: true; absence: Absence } | { ok: false; message: string }> {
  const check = checkPause(
    input.until,
    await listAbsences([assistantId], db),
    dayOf(now),
  );
  if (!check.ok) return check;
  const row = await db.assistantAbsence.create({
    data: {
      assistantId,
      startDate: dateOf(check.start),
      endDate: dateOf(check.end),
      reason: input.reason,
      byOwner: true,
      createdAt: now,
    },
  });
  return { ok: true, absence: toAbsence(row) };
}

/**
 * « Réactiver » (propriétaire) : met fin à tout ce qui rend l'assistant indisponible aujourd'hui, pause
 * ou absence déclarée. Les absences prévues plus tard restent.
 */
export async function resumeAssistant(
  assistantId: string,
  now: Date = new Date(),
  db: Db = prisma,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const today = dayOf(now);
  const current = (await listAbsences([assistantId], db)).filter(
    (a) => phaseOf(a, today) === "en_cours",
  );
  if (current.length === 0) {
    return { ok: false, message: "Cet assistant est déjà disponible." };
  }
  await db.assistantAbsence.updateMany({
    where: {
      id: { in: current.map((a) => a.id) },
      assistantId,
      cancelledAt: null,
    },
    data: { cancelledAt: now, endNotifiedAt: now },
  });
  return { ok: true };
}

export async function markNotified(
  absenceId: string,
  moment: "start" | "end",
  db: Db = prisma,
): Promise<void> {
  await db.assistantAbsence.update({
    where: { id: absenceId },
    data:
      moment === "start"
        ? { startNotifiedAt: new Date() }
        : { endNotifiedAt: new Date() },
  });
}
