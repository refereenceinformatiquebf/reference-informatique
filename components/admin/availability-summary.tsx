import { ActionButton, StatusBadge } from "@/components/admin/ui";
import {
  absentUntil,
  addDays,
  dayLabel,
  dayOf,
  durationLabel,
  ownerPaused,
  pastAbsences,
  pastStatus,
  periodLabel,
  phaseOf,
  untilLabel,
  upcomingAbsences,
  type Absence,
  type Day,
} from "@/lib/availability/rules";
import { cn } from "@/lib/utils";

/** Résumé des absences pour le propriétaire (tableau de bord et écran Équipe). Affichage seul. */

/** Une absence à venir est annoncée sur le tableau de bord deux semaines avant. */
const SOON_DAYS = 14;

export function AbsenceBanner({
  team,
  today,
}: {
  team: { id: string; name: string; absences?: Absence[] }[];
  today: Day;
}) {
  const states = team.map((member) => ({
    member,
    until: absentUntil(member.absences ?? [], today),
    paused: ownerPaused(member.absences ?? [], today),
    next: upcomingAbsences(member.absences ?? [], today)[0],
  }));
  const lines = states.filter(
    ({ until, next }) =>
      until || (next && next.start <= addDays(today, SOON_DAYS)),
  );
  if (lines.length === 0) return null;
  const away = lines.some((line) => line.until);
  const nobodyLeft = states.every((state) => state.until);

  return (
    <section
      aria-label="Disponibilité de l'équipe"
      className={cn(
        "rounded-2xl border p-4 sm:p-5",
        away
          ? "border-warning bg-warning-bg"
          : "border-line bg-paper shadow-card",
      )}
    >
      <ul className="flex flex-col gap-4">
        {lines.map(({ member, until, paused, next }) => (
          <li
            key={member.id}
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p
                className={cn(
                  "font-semibold",
                  until ? "text-warning-text" : "text-ink",
                )}
              >
                {until
                  ? `${member.name} est ${paused ? "en pause" : "indisponible"} ${untilLabel(until)}`
                  : `${member.name} sera indisponible ${periodLabel(next.start, next.end)}`}
              </p>
              <p className="text-ink-soft mt-0.5 text-sm">
                {!until
                  ? "Les commandes à relancer vous seront envoyées pendant ce temps."
                  : nobodyLeft
                    ? "C'est vous qui recevez les commandes à relancer par e-mail."
                    : "Les autres assistants continuent de recevoir les relances."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {until && nobodyLeft ? (
                <ActionButton
                  href="/admin/commandes?statut=EN_ATTENTE"
                  variant="secondary"
                  size="sm"
                >
                  Voir les commandes en attente
                </ActionButton>
              ) : null}
              <ActionButton href="/admin/equipe" variant="secondary" size="sm">
                Gérer
              </ActionButton>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AbsenceSection({
  absences,
  today,
  controls,
}: {
  absences: Absence[];
  today: Day;
  controls?: React.ReactNode;
}) {
  const until = absentUntil(absences, today);
  const paused = ownerPaused(absences, today);
  const current = absences.filter((a) => phaseOf(a, today) === "en_cours");
  const planned = [...current, ...upcomingAbsences(absences, today)];
  const past = pastAbsences(absences, today);

  return (
    <div className="mb-5">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h3 className="text-ink text-sm font-semibold">Disponibilité</h3>
        <StatusBadge
          label={
            until
              ? `${paused ? "En pause" : "Indisponible"} ${untilLabel(until)}`
              : "Disponible"
          }
          variant={until ? "warning" : "success"}
        />
        {controls ? <div className="sm:ml-auto">{controls}</div> : null}
      </div>
      {planned.length === 0 ? (
        <p className="text-ink-soft text-sm">Aucune absence prévue.</p>
      ) : (
        <ul className="divide-line divide-y">
          {planned.map((absence) => (
            <li key={absence.id} className="py-2 text-sm">
              <p className="text-ink font-medium first-letter:uppercase">
                {periodLabel(absence.start, absence.end)} ·{" "}
                {durationLabel(absence.start, absence.end)}
              </p>
              <p className="text-ink-soft text-[0.8125rem]">
                {absence.byOwner ? "Mise en pause par vous le" : "Déclarée le"}{" "}
                {dayLabel(dayOf(absence.createdAt))}
                {absence.reason ? ` · ${absence.reason}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
      {past.length > 0 ? (
        <details className="mt-2">
          <summary className="text-brand-text min-h-9 cursor-pointer py-2 text-sm font-medium">
            Absences passées ({past.length})
          </summary>
          <ul className="divide-line divide-y">
            {past.slice(0, 10).map((absence) => (
              <li
                key={absence.id}
                className="flex flex-wrap items-baseline justify-between gap-x-3 py-2 text-sm"
              >
                <span className="text-ink first-letter:uppercase">
                  {periodLabel(absence.start, absence.end)}
                  {absence.reason ? ` · ${absence.reason}` : ""}
                </span>
                <span className="text-ink-faint text-[0.8125rem]">
                  {pastStatus(absence, today)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
