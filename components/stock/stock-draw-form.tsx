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

const TAKE_LABEL: Record<StockKind, string> = {
  CODE_4: "Prendre un code",
  LICENCE_EN_LIGNE: "Prendre une licence en ligne",
  LICENCE_HORS_LIGNE: "Prendre une licence hors ligne",
};

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Un instant…" : label}
    </Button>
  );
}

/**
 * Distribution d'une licence ou d'un code, le plus simple possible : on choisit le type, on clique, la
 * valeur s'affiche en grand avec un bouton « Copier » (jamais deux fois la même valeur). Aucune
 * coordonnée du client n'est demandée : l'assistant copie la valeur et la donne lui-même. Lier la
 * valeur à un client (une de ses fiches, ou un nom) est FACULTATIF et replié : cela ne sert qu'à garder
 * une trace et à écrire « Bonjour Awa » dans le message.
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
  const [kind, setKind] = useState<StockKind>(
    initialKind ?? STOCK_KINDS.find((k) => available[k] > 0) ?? "CODE_4",
  );
  const [fiche, setFiche] = useState(
    initialFiche && fiches.some((f) => f.id === initialFiche)
      ? initialFiche
      : "",
  );
  const errors = state?.errors ?? {};
  const other = fiche === "";

  return (
    <div className="flex flex-col gap-6">
      <Form action={formAction} className="flex flex-col gap-5">
        <fieldset className="flex flex-col gap-3">
          <legend className="text-ink mb-2 text-sm font-medium">
            Que voulez-vous donner à votre client ?
          </legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {STOCK_KINDS.map((k) => {
              const left = available[k];
              return (
                <label
                  key={k}
                  className="border-line has-[:checked]:border-brand has-[:checked]:bg-brand-50 flex cursor-pointer flex-col gap-1 rounded-lg border p-3 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50"
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="kind"
                      value={k}
                      checked={kind === k}
                      onChange={() => setKind(k)}
                      disabled={left === 0}
                      className="size-4"
                    />
                    <span className="text-ink text-sm font-semibold">
                      {KIND_LABELS[k].short}
                    </span>
                  </span>
                  <span className="text-ink-soft text-xs">
                    {KIND_LABELS[k].hint}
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

        <details
          open={Boolean(initialFiche) || Boolean(errors.clientName)}
          className="border-line rounded-lg border"
        >
          <summary className="text-ink cursor-pointer px-4 py-3 text-sm font-medium">
            Pour un client précis ?{" "}
            <span className="text-ink-faint font-normal">(facultatif)</span>
          </summary>
          <div className="flex flex-col gap-4 px-4 pb-4">
            <p className="text-ink-faint text-xs">
              Inutile pour donner la valeur : copiez-la simplement. Cela sert
              seulement à garder une trace et à écrire le prénom du client dans
              le message.
            </p>
            {fiches.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="ficheId">Un de vos clients WhatsApp</Label>
                <Select
                  id="ficheId"
                  name="ficheId"
                  value={fiche}
                  onChange={(event) => setFiche(event.target.value)}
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
          </div>
        </details>

        {state && !state.ok ? (
          <p
            role="alert"
            className="border-danger bg-danger-bg text-danger-text rounded-lg border px-4 py-3 text-sm"
          >
            {state.message}
          </p>
        ) : null}
        <div>
          <Submit label={TAKE_LABEL[kind]} />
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
          <p className="bg-paper border-line text-ink tabular mt-3 rounded-lg border px-4 py-4 text-center font-mono text-2xl font-semibold tracking-wide break-all select-all sm:text-3xl">
            {state.result.value}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <CopyButton
              text={state.result.value}
              label="Copier"
              variant="primary"
              size="md"
            />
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
            ) : null}
          </div>
          <p className="text-ink-soft mt-3 text-xs">
            Cette valeur est à vous : elle ne sera plus jamais proposée à
            quelqu&apos;un d&apos;autre. Si vous la perdez, elle reste dans «
            Mes envois » ci-dessous.
          </p>
          <details className="mt-3">
            <summary className="text-brand-text cursor-pointer text-sm font-medium">
              Voir le message prêt à envoyer
            </summary>
            <pre className="bg-paper border-line text-ink mt-2 rounded-lg border p-3 font-sans text-sm whitespace-pre-wrap">
              {state.result.text}
            </pre>
            <div className="mt-2">
              <CopyButton
                text={state.result.text}
                label="Copier le message"
                size="md"
              />
            </div>
          </details>
        </section>
      ) : null}
    </div>
  );
}
