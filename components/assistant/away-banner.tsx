import { ActionButton } from "@/components/admin/ui";
import {
  absentUntil,
  ownerPaused,
  untilLabel,
  type Absence,
  type Day,
} from "@/lib/availability/rules";

/** Rappel en tête des pages de travail tant que l'assistant est absent ou en pause. */
export function AwayBanner({
  absences,
  today,
}: {
  absences: Absence[];
  today: Day;
}) {
  const until = absentUntil(absences, today);
  if (!until) return null;
  const state = ownerPaused(absences, today) ? "en pause" : "indisponible";
  return (
    <section
      aria-label={`Vous êtes ${state}`}
      className="border-warning bg-warning-bg mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
    >
      <p className="text-warning-text min-w-0 font-semibold">
        Vous êtes {state} {untilLabel(until)}.
      </p>
      <ActionButton
        href="/assistant/disponibilite"
        variant="secondary"
        size="sm"
      >
        Gérer ma disponibilité
      </ActionButton>
    </section>
  );
}
