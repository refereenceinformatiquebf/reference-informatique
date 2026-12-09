/**
 * Dates calendaires (colonnes DATE, « 2026-09-20 ») : jamais décalées d'un jour
 * selon le fuseau du serveur ou du navigateur, contrairement à
 * `new Date(...).toLocaleDateString()`. On travaille en UTC de bout en bout.
 */

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDay(value: string): boolean {
  if (!ISO_DAY.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** « 2026-09-20 » ou une Date lue d'une colonne DATE → « 2026-09-20 ». */
export function toIsoDay(value: string | Date): string {
  return typeof value === "string"
    ? value.slice(0, 10)
    : value.toISOString().slice(0, 10);
}

/** « 2026-09-20 » → Date à minuit UTC, prête pour une colonne DATE. */
export function fromIsoDay(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function todayIsoDay(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** « 20 septembre 2026 », et « 1er septembre 2026 » (le premier du mois s'écrit ainsi en français). */
export function formatCalendarDate(value: string | Date): string {
  const [year, month, day] = toIsoDay(value).split("-").map(Number);
  const text = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(
    "fr-FR",
    { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" },
  );
  return day === 1 ? text.replace(/^1 /, "1er ") : text;
}

/** « du 20 septembre 2026 au 20 octobre 2026 », ou « le 20 septembre 2026 » pour un seul jour. */
export function formatPeriod(start: string | Date, end: string | Date): string {
  const from = toIsoDay(start);
  const to = toIsoDay(end);
  return from === to
    ? `le ${formatCalendarDate(from)}`
    : `du ${formatCalendarDate(from)} au ${formatCalendarDate(to)}`;
}
