"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Panel } from "@/components/admin/ui";
import type { ActionResult } from "@/lib/admin/action";
import { PAYOUT_METHODS } from "@/lib/assistant/commission";

type Action = (
  state: ActionResult,
  formData: FormData,
) => Promise<ActionResult>;

function Submit({ children }: { children: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Enregistrement…" : children}
    </Button>
  );
}

function Feedback({ state }: { state: ActionResult }) {
  if (!state) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={`text-sm ${state.ok ? "text-success-text" : "text-danger-text"}`}
    >
      {state.message}
    </p>
  );
}

/**
 * Taux de commission : un nouveau taux est une NOUVELLE ÉTAPE à partir d'une date, le passé ne
 * change jamais. Réservé au propriétaire (l'action revérifie le rôle).
 */
export function RateForm({
  action,
  assistantId,
  currentPercent,
  today,
  history,
}: {
  action: Action;
  assistantId: string;
  currentPercent: string;
  today: string;
  history: { from: string; label: string }[];
}) {
  const [state, formAction] = useActionState<ActionResult, FormData>(
    action,
    undefined,
  );
  return (
    <Panel
      title="Taux de commission"
      subtitle="Un nouveau taux s'applique à partir de sa date : ce qui est déjà gagné ne bouge pas."
    >
      <Form
        action={formAction}
        className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      >
        <input type="hidden" name="assistantId" value={assistantId} />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="percent">Taux (%)</Label>
          <Input
            id="percent"
            name="percent"
            inputMode="decimal"
            defaultValue={currentPercent}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="effectiveFrom">À partir du</Label>
          <Input
            id="effectiveFrom"
            name="effectiveFrom"
            type="date"
            defaultValue={today}
            required
          />
        </div>
        <Submit>Enregistrer le taux</Submit>
      </Form>
      <div className="mt-3 min-h-5">
        <Feedback state={state} />
      </div>
      {history.length > 0 ? (
        <ul className="text-ink-soft mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {history.map((step) => (
            <li key={step.from}>
              Depuis le {step.from} :{" "}
              <strong className="text-ink">{step.label}</strong>
            </li>
          ))}
        </ul>
      ) : null}
    </Panel>
  );
}

/** Enregistrement d'un versement de commission (avance possible : le solde s'affiche alors en négatif). */
export function PayoutForm({
  action,
  assistantId,
  today,
  balanceLabel,
}: {
  action: Action;
  assistantId: string;
  today: string;
  balanceLabel: string;
}) {
  const [state, formAction] = useActionState<ActionResult, FormData>(
    action,
    undefined,
  );
  return (
    <Panel
      title="Enregistrer un versement"
      subtitle={`Reste à verser aujourd'hui : ${balanceLabel}`}
    >
      <Form
        action={formAction}
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        <input type="hidden" name="assistantId" value={assistantId} />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="amount">Montant (F CFA)</Label>
          <Input
            id="amount"
            name="amount"
            inputMode="numeric"
            placeholder="Par exemple 15000"
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="paidOn">Date du versement</Label>
          <Input
            id="paidOn"
            name="paidOn"
            type="date"
            defaultValue={today}
            max={today}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="method">Mode</Label>
          <Select id="method" name="method" defaultValue={PAYOUT_METHODS[1]}>
            {PAYOUT_METHODS.map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="note">Note (facultative)</Label>
          <Input
            id="note"
            name="note"
            maxLength={300}
            placeholder="Par exemple : acompte de décembre"
          />
        </div>
        <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
          <Submit>Enregistrer le versement</Submit>
          <Feedback state={state} />
        </div>
      </Form>
    </Panel>
  );
}
