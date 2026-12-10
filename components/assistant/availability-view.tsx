import { AdminAction } from "@/components/admin/admin-action";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { AvailabilityCalendar } from "@/components/assistant/availability-calendar";
import type { ActionResult } from "@/lib/admin/action";
import {
  OPEN_END,
  absentUntil,
  addDays,
  dayLabel,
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

type Action = (
  state: ActionResult,
  formData: FormData,
) => Promise<ActionResult>;

/** La page « Disponibilité » de l'assistant. Affichage seul : les actions sont fournies par la page. */
export function AvailabilityView({
  absences,
  today,
  declareAction,
  stopAction,
}: {
  absences: Absence[];
  today: Day;
  declareAction: Action;
  stopAction: Action;
}) {
  const current = absences.find((a) => phaseOf(a, today) === "en_cours");
  const until = absentUntil(absences, today);
  const paused = ownerPaused(absences, today);
  const upcoming = upcomingAbsences(absences, today);
  const past = pastAbsences(absences, today).slice(0, 8);

  return (
    <>
      <AdminHeader
        title="Ma disponibilité"
        subtitle="Prévenez quand vous ne pouvez pas travailler : pendant ce temps, les commandes à relancer partent au propriétaire."
      />

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          {paused && until ? (
            <section className="border-warning bg-warning-bg rounded-2xl border p-4 sm:p-6">
              <p className="text-warning-text text-lg font-semibold">
                Vous êtes en pause {untilLabel(until)}
              </p>
              <p className="text-ink mt-1 text-sm">
                C&apos;est une décision du propriétaire, qui reçoit les
                commandes à relancer pendant ce temps.{" "}
                {until === OPEN_END
                  ? "Elles vous reviendront dès que vous serez réactivé."
                  : `Elles vous reviennent automatiquement le ${dayLabel(addDays(until, 1))}.`}
              </p>
            </section>
          ) : current && until ? (
            <section className="border-warning bg-warning-bg rounded-2xl border p-4 sm:p-6">
              <p className="text-warning-text text-lg font-semibold">
                Vous êtes indisponible {untilLabel(until)}
              </p>
              <p className="text-ink mt-1 text-sm">
                Les commandes à relancer arrivent chez le propriétaire. Elles
                vous reviennent automatiquement le {dayLabel(addDays(until, 1))}
                .
              </p>
              <p className="text-ink-soft mt-1 mb-4 text-sm">
                {current.startNotifiedAt
                  ? "Le propriétaire a été prévenu par e-mail."
                  : "Le propriétaire recevra l'e-mail au prochain envoi automatique."}
              </p>
              <AdminAction
                action={stopAction}
                hidden={{ absenceId: current.id }}
                label="Je suis de retour"
                variant="primary"
                size="md"
                confirm={{
                  title: "Vous êtes de retour ?",
                  description:
                    "Les commandes à relancer vous arriveront de nouveau dès maintenant, et le propriétaire en sera prévenu.",
                  confirmLabel: "Oui, je suis de retour",
                }}
              />
            </section>
          ) : (
            <section className="border-line bg-success-bg rounded-2xl border p-4 sm:p-6">
              <p className="text-success-text text-lg font-semibold">
                Vous êtes disponible
              </p>
              <p className="text-ink mt-1 mb-4 text-sm">
                Les commandes à relancer vous arrivent par e-mail, à 9 h, 13 h
                et 19 h.
              </p>
              <AdminAction
                action={declareAction}
                hidden={{ start: today, end: today }}
                label="Je suis indisponible aujourd'hui"
                variant="outline"
                size="md"
                className="bg-paper"
                confirm={{
                  title: "Indisponible aujourd'hui ?",
                  description:
                    "Jusqu'à ce soir, les commandes à relancer partent au propriétaire, qui est prévenu par e-mail. Elles vous reviennent automatiquement demain.",
                  confirmLabel: "Oui, aujourd'hui",
                  reasonLabel: "Motif (facultatif)",
                }}
              />
            </section>
          )}

          {until === OPEN_END ? null : (
            <Panel
              title="Prévoir une absence"
              subtitle="Une journée ou plusieurs, aujourd'hui ou plus tard."
            >
              <AvailabilityCalendar
                action={declareAction}
                today={today}
                taken={absences
                  .filter((a) =>
                    ["en_cours", "a_venir"].includes(phaseOf(a, today)),
                  )
                  .map(({ start, end }) => ({ start, end }))}
              />
            </Panel>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <Panel title="Absences à venir">
            {upcoming.length === 0 ? (
              <p className="text-ink-soft text-sm">Aucune absence prévue.</p>
            ) : (
              <ul className="divide-line divide-y">
                {upcoming.map((absence) => (
                  <li
                    key={absence.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-ink text-sm font-semibold first-letter:uppercase">
                        {periodLabel(absence.start, absence.end)}
                      </p>
                      <p className="text-ink-soft text-[0.8125rem]">
                        {durationLabel(absence.start, absence.end)}
                        {absence.reason ? ` · ${absence.reason}` : ""}
                      </p>
                    </div>
                    <AdminAction
                      action={stopAction}
                      hidden={{ absenceId: absence.id }}
                      label="Annuler"
                      variant="ghost"
                      confirm={{
                        title: "Annuler cette absence ?",
                        description: `Vous resterez disponible ${periodLabel(absence.start, absence.end)}. Le propriétaire en sera prévenu.`,
                        confirmLabel: "Annuler l'absence",
                      }}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {past.length > 0 ? (
            <Panel title="Historique">
              <ul className="divide-line divide-y">
                {past.map((absence) => (
                  <li
                    key={absence.id}
                    className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2.5 first:pt-0 last:pb-0"
                  >
                    <span className="text-ink min-w-0 text-sm first-letter:uppercase">
                      {periodLabel(absence.start, absence.end)}
                    </span>
                    <span className="text-ink-faint text-[0.8125rem]">
                      {pastStatus(absence, today)}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>
      </div>
    </>
  );
}
