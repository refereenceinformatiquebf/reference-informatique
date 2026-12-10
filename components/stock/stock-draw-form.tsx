"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { CopyButton } from "@/components/stock/copy-button";
import { IconWhatsapp } from "@/components/icons";
import type { DrawState } from "@/lib/actions/assistant/stock";
import { KIND_LABELS, STOCK_KINDS, type StockKind } from "@/lib/stock/rules";

type Fiche = { id: string; name: string; phone: string };

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Préparation…" : "Prendre et préparer le message"}
    </Button>
  );
}

/**
 * Distribution d'une licence ou d'un code : on choisit le type et le client, la valeur est prise dans
 * le stock (jamais deux fois la même) et le message WhatsApp est prêt à envoyer.
 */
export function StockDrawForm({
  action,
  available,
  fiches,
  initialKind,
  initialFiche,
}: {
  action: (state: DrawState, formData: FormData) => Promise<DrawState>;
  available: Record<StockKind, number>;
  fiches: Fiche[];
  initialKind?: StockKind;
  initialFiche?: string;
}) {
  const [state, formAction] = useActionState<DrawState, FormData>(
    action,
    undefined,
  );
  const [fiche, setFiche] = useState(
    initialFiche && fiches.some((f) => f.id === initialFiche)
      ? initialFiche
      : fiches.length > 0
        ? ""
        : "autre",
  );
  const errors = state?.errors ?? {};
  const other = fiche === "" || fiche === "autre";

  return (
    <div className="flex flex-col gap-6">
      <Form action={formAction} className="flex flex-col gap-5">
        <fieldset className="border-line flex flex-col gap-3 rounded-lg border p-4">
          <legend className="text-ink px-1 text-sm font-medium">
            Que voulez-vous envoyer ?
          </legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {STOCK_KINDS.map((kind) => {
              const left = available[kind];
              return (
                <label
                  key={kind}
                  className="border-line has-[:checked]:border-brand has-[:checked]:bg-brand-50 flex cursor-pointer flex-col gap-1 rounded-lg border p-3 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50"
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="kind"
                      value={kind}
                      defaultChecked={
                        initialKind ? initialKind === kind : kind === "CODE_4"
                      }
                      disabled={left === 0}
                      className="size-4"
                    />
                    <span className="text-ink text-sm font-semibold">
                      {KIND_LABELS[kind].short}
                    </span>
                  </span>
                  <span className="text-ink-soft text-xs">
                    {KIND_LABELS[kind].hint}
                  </span>
                  <span
                    className={`text-xs font-medium ${left === 0 ? "text-danger-text" : left <= 10 ? "text-warning-text" : "text-ink-faint"}`}
                  >
                    {left === 0
                      ? "Épuisé"
                      : `${left} disponible${left > 1 ? "s" : ""}`}
                  </span>
                </label>
              );
            })}
          </div>
          <FieldError message={errors.kind?.[0]} />
        </fieldset>

        <fieldset className="border-line flex flex-col gap-4 rounded-lg border p-4">
          <legend className="text-ink px-1 text-sm font-medium">
            Pour quel client ?
          </legend>
          {fiches.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ficheId">Un de vos clients WhatsApp</Label>
              <Select
                id="ficheId"
                name="ficheId"
                value={other ? "" : fiche}
                onChange={(event) => setFiche(event.target.value || "autre")}
              >
                <option value="">Autre client…</option>
                {fiches.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} — {f.phone}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
          {other ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="clientName">Nom du client</Label>
                <Input
                  id="clientName"
                  name="clientName"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(errors.clientName)}
                />
                <FieldError message={errors.clientName?.[0]} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="clientPhone">
                  Téléphone WhatsApp (facultatif)
                </Label>
                <Input
                  id="clientPhone"
                  name="clientPhone"
                  inputMode="tel"
                  placeholder="+226 70 12 34 56"
                  autoComplete="off"
                />
              </div>
            </div>
          ) : null}
        </fieldset>

        {state && !state.ok ? (
          <p
            role="alert"
            className="border-danger bg-danger-bg text-danger-text rounded-lg border px-4 py-3 text-sm"
          >
            {state.message}
          </p>
        ) : null}
        <div>
          <Submit />
        </div>
      </Form>

      {state?.ok && state.result ? (
        <section
          aria-labelledby="resultat"
          className="border-success bg-success-bg rounded-xl border p-4 sm:p-5"
        >
          <h2 id="resultat" className="text-success-text text-sm font-semibold">
            {state.message}
          </h2>
          <p className="text-ink-soft mt-1 text-xs">
            Cette valeur est maintenant attribuée à {state.result.clientName} :
            elle ne sera plus jamais proposée à quelqu&apos;un d&apos;autre.
          </p>
          <p className="bg-paper border-line text-ink tabular mt-3 rounded-lg border px-4 py-3 text-center font-mono text-lg font-semibold tracking-wide break-all">
            {state.result.value}
          </p>
          <pre className="bg-paper border-line text-ink mt-3 rounded-lg border p-3 font-sans text-sm whitespace-pre-wrap">
            {state.result.text}
          </pre>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {state.result.whatsappUrl ? (
              <a
                href={state.result.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-green-600 px-5 py-2.5 text-sm font-medium text-white hover:brightness-110"
              >
                <IconWhatsapp size={18} />
                Envoyer sur WhatsApp
              </a>
            ) : (
              <p className="text-ink-soft text-xs">
                Pas de numéro : copiez le message et envoyez-le vous-même.
              </p>
            )}
            <CopyButton
              text={state.result.text}
              label="Copier le message"
              size="md"
            />
            <CopyButton
              text={state.result.value}
              label="Copier seulement la valeur"
              variant="ghost"
              size="md"
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}
