"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { IconFleche } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ActionResult } from "@/lib/admin/action";
import {
  MAX_ADVANCE_DAYS,
  MAX_REASON_LENGTH,
  addDays,
  countDays,
  dayLabel,
  daysLabel,
  monthCells,
  monthLabel,
  periodLabel,
  shiftMonth,
  type Day,
} from "@/lib/availability/rules";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"];

function Submit({ ready }: { ready: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={!ready || pending}>
      {pending ? "Enregistrement…" : "Confirmer mon absence"}
    </Button>
  );
}

const monthButton =
  "border-line text-ink hover:border-brand flex size-11 items-center justify-center rounded-full border disabled:pointer-events-none disabled:opacity-35";

/**
 * Calendrier de déclaration d'absence : on touche le premier jour, puis le dernier (un seul jour
 * touché = une journée). Les jours déjà pris sont en orange.
 */
export function AvailabilityCalendar({
  action,
  today,
  taken,
}: {
  action: (state: ActionResult, formData: FormData) => Promise<ActionResult>;
  today: Day;
  /** Absences en cours ou à venir. */
  taken: { start: Day; end: Day }[];
}) {
  const [state, formAction] = useActionState<ActionResult, FormData>(
    action,
    undefined,
  );
  const [month, setMonth] = useState(today.slice(0, 7));
  const [start, setStart] = useState<Day | null>(null);
  const [end, setEnd] = useState<Day | null>(null);
  const [reason, setReason] = useState("");
  // Après un enregistrement réussi, le calendrier repart vide (ajusté pendant le rendu).
  const [handled, setHandled] = useState(state);
  if (state !== handled) {
    setHandled(state);
    if (state?.ok) {
      setStart(null);
      setEnd(null);
      setReason("");
    }
  }

  const last = end ?? start;
  const max = addDays(today, MAX_ADVANCE_DAYS);
  const isTaken = (day: Day) =>
    taken.some((range) => range.start <= day && day <= range.end);
  const pick = (day: Day) => {
    if (start && !end && day >= start) {
      setEnd(day);
    } else {
      setStart(day);
      setEnd(null);
    }
  };
  const shortcuts = [
    { label: "Aujourd'hui", from: today, to: today },
    { label: "Demain", from: addDays(today, 1), to: addDays(today, 1) },
    { label: "7 jours", from: today, to: addDays(today, 6) },
  ];

  return (
    <Form action={formAction} className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {shortcuts.map(({ label, from, to }) => (
          <button
            key={label}
            type="button"
            disabled={taken.some((r) => from <= r.end && to >= r.start)}
            aria-pressed={start === from && last === to}
            onClick={() => {
              setStart(from);
              setEnd(to);
              setMonth(from.slice(0, 7));
            }}
            className="border-line-strong text-ink hover:border-brand aria-pressed:border-brand aria-pressed:bg-brand-50 aria-pressed:text-brand-text min-h-11 rounded-full border px-4 text-sm font-medium disabled:pointer-events-none disabled:opacity-40"
          >
            {label}
          </button>
        ))}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Mois précédent"
            disabled={month <= today.slice(0, 7)}
            onClick={() => setMonth(shiftMonth(month, -1))}
            className={monthButton}
          >
            <IconFleche size={18} className="rotate-180" />
          </button>
          <p aria-live="polite" className="text-ink font-semibold capitalize">
            {monthLabel(month)}
          </p>
          <button
            type="button"
            aria-label="Mois suivant"
            disabled={month >= max.slice(0, 7)}
            onClick={() => setMonth(shiftMonth(month, 1))}
            className={monthButton}
          >
            <IconFleche size={18} />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((name) => (
            <span
              key={name}
              aria-hidden
              className="text-ink-faint py-1 text-xs"
            >
              {name}
            </span>
          ))}
          {monthCells(month).map((day, index) => {
            if (!day) return <span key={`vide-${index}`} />;
            const busy = isTaken(day);
            const out = day < today || day > max;
            const selected = !!start && !!last && day >= start && day <= last;
            return (
              <button
                key={day}
                type="button"
                data-day={day}
                disabled={busy || out}
                aria-pressed={selected}
                aria-label={`${dayLabel(day)}${busy ? " (déjà indisponible)" : ""}`}
                onClick={() => pick(day)}
                className={cn(
                  "tabular min-h-11 rounded-md text-sm",
                  selected
                    ? "bg-brand text-brand-contrast font-semibold"
                    : busy
                      ? "bg-warning-bg text-warning-text font-semibold"
                      : out
                        ? "text-ink-faint opacity-40"
                        : "text-ink hover:bg-brand-50",
                  day === today && !selected && "ring-brand ring-1 ring-inset",
                )}
              >
                {Number(day.slice(8))}
              </button>
            );
          })}
        </div>
        {taken.length > 0 ? (
          <p className="text-ink-faint mt-2 text-xs">
            En orange : les jours où vous êtes déjà indisponible.
          </p>
        ) : null}
      </div>

      <p
        role="status"
        className="bg-paper-raised text-ink rounded-lg p-3 text-sm"
      >
        {start && last ? (
          <>
            Vous serez indisponible <strong>{periodLabel(start, last)}</strong>{" "}
            ({daysLabel(countDays(start, last))}).
            {!end ? " Touchez un autre jour pour aller plus loin." : ""}
          </>
        ) : (
          "Touchez le premier jour de votre absence, puis le dernier."
        )}
      </p>

      <input type="hidden" name="start" value={start ?? ""} />
      <input type="hidden" name="end" value={last ?? ""} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="absence-reason">Motif (facultatif)</Label>
        <Input
          id="absence-reason"
          name="reason"
          maxLength={MAX_REASON_LENGTH}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Voyage, maladie, examen…"
        />
      </div>
      <Submit ready={!!start} />
      {state ? (
        <p
          role={state.ok ? "status" : "alert"}
          className={cn(
            "text-sm",
            state.ok ? "text-success-text" : "text-danger-text",
          )}
        >
          {state.message}
        </p>
      ) : null}
    </Form>
  );
}
