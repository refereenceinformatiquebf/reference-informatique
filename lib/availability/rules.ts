/**
 * Disponibilité d'un assistant : règles PURES (ni base ni réseau), partagées par l'écran, les actions,
 * le rapport par e-mail et les tests.
 *
 * Un « jour » est un texte AAAA-MM-JJ à l'heure du Burkina Faso, qui est aussi l'heure UTC. Une absence
 * couvre son premier ET son dernier jour.
 */

export const MAX_ABSENCE_DAYS = 90;
export const MAX_ADVANCE_DAYS = 365;
export const MAX_REASON_LENGTH = 200;

export type Day = string;

/** Dernier jour d'une pause sans date de fin (« jusqu'à nouvel ordre »). */
export const OPEN_END: Day = "9999-12-31";

export type Absence = {
  id: string;
  assistantId: string;
  start: Day;
  end: Day;
  reason: string | null;
  /** Pause décidée par le propriétaire : lui seul peut y mettre fin. */
  byOwner: boolean;
  createdAt: Date;
  /** Annulée avant son début, ou écourtée. */
  cancelledAt: Date | null;
  startNotifiedAt: Date | null;
  endNotifiedAt: Date | null;
};

type Period = Pick<Absence, "start" | "end" | "cancelledAt">;

const DAY_MS = 86_400_000;

export const dayOf = (date: Date): Day => date.toISOString().slice(0, 10);
export const dateOf = (day: Day): Date => new Date(`${day}T00:00:00.000Z`);

export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = dateOf(value);
  return !Number.isNaN(date.getTime()) && dayOf(date) === value;
}

export const addDays = (day: Day, count: number): Day =>
  dayOf(new Date(dateOf(day).getTime() + count * DAY_MS));

/** Nombre de jours couverts, premier et dernier compris. */
export const countDays = (start: Day, end: Day): number =>
  Math.round((dateOf(end).getTime() - dateOf(start).getTime()) / DAY_MS) + 1;

export const daysLabel = (count: number) =>
  `${count} jour${count > 1 ? "s" : ""}`;

/** « 12 décembre 2026 » */
export function dayLabel(day: Day): string {
  return dateOf(day).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** « le 12 décembre 2026 », « du 12 au 15 décembre 2026 », « du 30 décembre 2026 au 2 janvier 2027 ». */
export function periodLabel(start: Day, end: Day): string {
  if (end === OPEN_END) return `à partir du ${dayLabel(start)}`;
  if (start === end) return `le ${dayLabel(start)}`;
  const from =
    start.slice(0, 7) === end.slice(0, 7)
      ? String(Number(start.slice(8)))
      : start.slice(0, 4) === end.slice(0, 4)
        ? dayLabel(start).replace(` ${start.slice(0, 4)}`, "")
        : dayLabel(start);
  return `du ${from} au ${dayLabel(end)}`;
}

/** « jusqu'au 12 décembre 2026 » ou « jusqu'à nouvel ordre ». */
export const untilLabel = (until: Day) =>
  until === OPEN_END ? "jusqu'à nouvel ordre" : `jusqu'au ${dayLabel(until)}`;

/** « 3 jours » ou « jusqu'à nouvel ordre ». */
export const durationLabel = (start: Day, end: Day) =>
  end === OPEN_END ? untilLabel(end) : daysLabel(countDays(start, end));

export type Phase = "en_cours" | "a_venir" | "terminee" | "annulee";

export function phaseOf(absence: Period, today: Day): Phase {
  if (absence.cancelledAt) {
    // Écourtée après son premier jour : elle a bien eu lieu, en partie.
    return dayOf(absence.cancelledAt) > absence.start ? "terminee" : "annulee";
  }
  if (today < absence.start) return "a_venir";
  if (today > absence.end) return "terminee";
  return "en_cours";
}

/**
 * Dernier jour d'absence d'affilée à partir d'aujourd'hui (deux périodes qui se suivent n'en font
 * qu'une), ou null si l'assistant est disponible aujourd'hui.
 */
export function absentUntil(
  absences: readonly Period[],
  today: Day,
): Day | null {
  let until: Day | null = null;
  let cursor = today;
  for (;;) {
    const covering = absences.find(
      (a) => !a.cancelledAt && a.start <= cursor && cursor <= a.end,
    );
    if (!covering) return until;
    until = covering.end;
    if (until === OPEN_END) return until;
    cursor = addDays(covering.end, 1);
  }
}

/** Le propriétaire a-t-il mis l'assistant en pause aujourd'hui ? */
export const ownerPaused = (
  absences: readonly (Period & { byOwner: boolean })[],
  today: Day,
) => absences.some((a) => a.byOwner && phaseOf(a, today) === "en_cours");

/** Les périodes à venir, la plus proche d'abord. */
export function upcomingAbsences<T extends Period>(
  absences: readonly T[],
  today: Day,
): T[] {
  return absences
    .filter((a) => phaseOf(a, today) === "a_venir")
    .sort((a, b) => a.start.localeCompare(b.start));
}

/** Les périodes passées ou annulées, la plus récente d'abord. */
export function pastAbsences<T extends Period>(
  absences: readonly T[],
  today: Day,
): T[] {
  return absences
    .filter((a) => ["terminee", "annulee"].includes(phaseOf(a, today)))
    .sort((a, b) => b.start.localeCompare(a.start));
}

/** Ce qu'est devenue une absence passée : terminée, annulée, ou écourtée par un retour. */
export function pastStatus(absence: Period, today: Day): string {
  if (phaseOf(absence, today) === "annulee") return "Annulée";
  return absence.cancelledAt
    ? `Retour le ${dayLabel(dayOf(absence.cancelledAt))}`
    : "Terminée";
}

/** Qui peut recevoir le rapport aujourd'hui, et qui est absent (avec son dernier jour d'absence). */
export function splitByAvailability<T extends { id: string }>(
  assistants: readonly T[],
  absences: readonly Absence[],
  today: Day,
): { available: T[]; absent: (T & { until: Day })[] } {
  const available: T[] = [];
  const absent: (T & { until: Day })[] = [];
  for (const assistant of assistants) {
    const until = absentUntil(
      absences.filter((a) => a.assistantId === assistant.id),
      today,
    );
    if (until) absent.push({ ...assistant, until });
    else available.push(assistant);
  }
  return { available, absent };
}

/**
 * L'avis à envoyer pour une absence au moment d'un passage automatique :
 * « start » (elle commence), « end » (retour), « silent_end » (une autre période prend la suite : on
 * note la fin sans annoncer de retour) ou rien. Une absence annulée a déjà été annoncée à ce moment-là.
 */
export function dueNotice(
  absence: Absence,
  all: readonly Absence[],
  today: Day,
): "start" | "end" | "silent_end" | null {
  if (absence.cancelledAt) return null;
  const phase = phaseOf(absence, today);
  // Une pause est décidée par le propriétaire : inutile de la lui annoncer.
  if (phase === "en_cours" && !absence.startNotifiedAt && !absence.byOwner)
    return "start";
  if (phase === "terminee" && !absence.endNotifiedAt) {
    return absentUntil(all, today) ? "silent_end" : "end";
  }
  return null;
}

export type PeriodCheck =
  { ok: true; start: Day; end: Day } | { ok: false; message: string };

/** La période saisie est-elle acceptable ? Un dernier jour vide veut dire « une seule journée ». */
export function checkPeriod(
  input: { start: string; end: string },
  existing: readonly Period[],
  today: Day,
): PeriodCheck {
  const { start } = input;
  const end = input.end || input.start;
  const refuse = (message: string) => ({ ok: false as const, message });
  if (!isDay(start)) return refuse("Choisissez le jour de votre absence.");
  if (!isDay(end))
    return refuse("Choisissez le dernier jour de votre absence.");
  if (start < today) return refuse("Ce jour est déjà passé.");
  if (end < start)
    return refuse("Le dernier jour doit venir après le premier.");
  if (countDays(start, end) > MAX_ABSENCE_DAYS)
    return refuse(
      `Une absence ne peut pas dépasser ${MAX_ABSENCE_DAYS} jours.`,
    );
  if (start > addDays(today, MAX_ADVANCE_DAYS))
    return refuse("Choisissez une date dans l'année qui vient.");
  const clash = existing.find(
    (a) =>
      ["en_cours", "a_venir"].includes(phaseOf(a, today)) &&
      start <= a.end &&
      end >= a.start,
  );
  if (clash)
    return refuse(
      `Vous avez déjà une absence ${periodLabel(clash.start, clash.end)}. Annulez-la d'abord pour la changer.`,
    );
  return { ok: true, start, end };
}

/** Pause par le propriétaire : à partir d'aujourd'hui, jusqu'à une date ou jusqu'à nouvel ordre. */
export function checkPause(
  until: string,
  existing: readonly (Period & { byOwner: boolean })[],
  today: Day,
): PeriodCheck {
  const end = until || OPEN_END;
  if (!isDay(end) || end < today)
    return { ok: false, message: "Choisissez une date à venir." };
  if (ownerPaused(existing, today))
    return { ok: false, message: "Cet assistant est déjà en pause." };
  return { ok: true, start: today, end };
}

/** Cases d'un mois « AAAA-MM » pour un calendrier qui commence le lundi (null = case vide). */
export function monthCells(month: string): (Day | null)[] {
  const [year, index] = month.split("-").map(Number);
  const offset = (dateOf(`${month}-01`).getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, index, 0)).getUTCDate();
  return [
    ...Array<null>(offset).fill(null),
    ...Array.from(
      { length: count },
      (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`,
    ),
  ];
}

export function shiftMonth(month: string, by: number): string {
  const [year, index] = month.split("-").map(Number);
  return dayOf(new Date(Date.UTC(year, index - 1 + by, 1))).slice(0, 7);
}

/** « décembre 2026 » */
export function monthLabel(month: string): string {
  return dateOf(`${month}-01`).toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
