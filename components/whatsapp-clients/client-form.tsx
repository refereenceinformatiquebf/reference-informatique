"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/ui/field-error";
import { Form } from "@/components/ui/form";
import { PhoneField } from "@/components/whatsapp-clients/phone-field";
import { formatDate } from "@/lib/format";
import type { ClientFormState } from "@/lib/whatsapp-clients/actions-core";
import { cn } from "@/lib/utils";

export type ClientFormValues = {
  id?: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  serviceName: string;
  amountPaid: string;
  servedOn: string;
  notes: string;
};

function Submit({ children }: { children: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Enregistrement…" : children}
    </Button>
  );
}

/** Nombre de pastilles de service proposées d'un geste (les autres restent dans la liste de saisie). */
const MAX_CHIPS = 6;

/**
 * Formulaire d'une fiche « Client WhatsApp » (création et modification), pensé pour aller vite sur
 * téléphone : prénom et nom, le pays PUIS le numéro, l'e-mail ; puis le service (une pastille d'un
 * geste, ou à saisir), le montant, la date (AUJOURD'HUI par défaut, modifiable) et une note facultative.
 * Le même composant sert l'assistant et l'administration : l'action serveur et les adresses de retour
 * sont des paramètres.
 */
export function ClientForm({
  action,
  mode,
  values,
  suggestions,
  today,
  emailsEnabled,
  detailBase,
  cancelHref,
  receiptNumber,
  editNote,
}: {
  action: (
    state: ClientFormState,
    formData: FormData,
  ) => Promise<ClientFormState>;
  mode: "create" | "edit";
  values: ClientFormValues;
  suggestions: string[];
  today: string;
  emailsEnabled: boolean;
  /** Début de l'adresse des fiches (la fiche s'ouvre à `${detailBase}/<id>` après l'enregistrement). */
  detailBase: string;
  cancelHref: string;
  /** Numéro du reçu déjà établi : verrouille le montant, la date et le service. */
  receiptNumber?: string | null;
  /** Temps restant pour corriger la fiche (assistant : 24 h après l'enregistrement). */
  editNote?: string | null;
}) {
  const router = useRouter();
  const [state, formAction] = useActionState<ClientFormState, FormData>(
    action,
    undefined,
  );
  const [phone, setPhone] = useState(values.phone);
  const [email, setEmail] = useState(values.email);
  const [service, setService] = useState(values.serviceName);
  const [servedOn, setServedOn] = useState(values.servedOn);
  const errors = state?.errors ?? {};
  const listId = useId();
  const locked = Boolean(receiptNumber);

  useEffect(() => {
    if (state?.ok && state.id) {
      router.push(`${detailBase}/${state.id}?ok=${state.flash ?? "updated"}`);
    }
  }, [state, router, detailBase]);

  const showEmailBox =
    mode === "create" && emailsEnabled && /\S+@\S+\.\S+/.test(email);

  return (
    <Form action={formAction} className="flex flex-col gap-5">
      {values.id ? (
        <input type="hidden" name="clientId" value={values.id} />
      ) : null}

      {editNote ? (
        <p
          role="note"
          className="bg-brand-50 text-ink-soft rounded-md px-3 py-2 text-xs"
        >
          {editNote}
        </p>
      ) : null}

      <fieldset className="border-line flex flex-col gap-4 rounded-lg border p-4">
        <legend className="text-ink px-1 text-sm font-medium">Le client</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="firstName">Prénom</Label>
            <Input
              id="firstName"
              name="firstName"
              defaultValue={values.firstName}
              autoComplete="off"
              required
              aria-invalid={Boolean(errors.firstName)}
            />
            <FieldError message={errors.firstName?.[0]} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lastName">Nom</Label>
            <Input
              id="lastName"
              name="lastName"
              defaultValue={values.lastName}
              autoComplete="off"
              required
              aria-invalid={Boolean(errors.lastName)}
            />
            <FieldError message={errors.lastName?.[0]} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="phone-input">Téléphone WhatsApp</Label>
          <PhoneField
            id="phone-input"
            value={phone}
            onChange={setPhone}
            required
            invalid={Boolean(errors.phone)}
          />
          <input type="hidden" name="phone" value={phone} />
          <p className="text-ink-faint text-xs">
            Choisissez le pays, puis tapez le numéro sans l&apos;indicatif.
          </p>
          <FieldError message={errors.phone?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Adresse e-mail (facultative)</Label>
          <Input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={Boolean(errors.email)}
          />
          <p className="text-ink-faint text-xs">
            Sert à envoyer au client la confirmation de son service, et son reçu
            s&apos;il en demande un.
          </p>
          <FieldError message={errors.email?.[0]} />
        </div>
      </fieldset>

      <fieldset className="border-line flex flex-col gap-4 rounded-lg border p-4">
        <legend className="text-ink px-1 text-sm font-medium">
          Le service payé
        </legend>
        {locked ? (
          <p
            role="note"
            className="bg-brand-50 text-ink-soft rounded-md px-3 py-2 text-xs"
          >
            Le reçu {receiptNumber} a déjà été établi : le service, le montant
            et la date ne peuvent plus être modifiés.
          </p>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="serviceName">Service payé</Label>
          <Input
            id="serviceName"
            name="serviceName"
            list={listId}
            value={service}
            onChange={(event) => setService(event.target.value)}
            placeholder="Par exemple : Activation de Windows 11"
            autoComplete="off"
            required
            readOnly={locked}
            aria-invalid={Boolean(errors.serviceName)}
          />
          <datalist id={listId}>
            {suggestions.map((suggestion) => (
              <option key={suggestion} value={suggestion} />
            ))}
          </datalist>
          {!locked && suggestions.length > 0 ? (
            <div
              className="mt-1 flex flex-wrap gap-2"
              role="group"
              aria-label="Services fréquents"
            >
              {suggestions.slice(0, MAX_CHIPS).map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setService(suggestion)}
                  aria-pressed={service === suggestion}
                  className={cn(
                    "min-h-9 rounded-full border px-3 text-[0.8125rem] transition-colors",
                    service === suggestion
                      ? "border-brand bg-brand-50 text-brand-text font-medium"
                      : "border-line-strong bg-paper text-ink-soft hover:border-brand hover:text-brand-text",
                  )}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          ) : null}
          <FieldError message={errors.serviceName?.[0]} />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="amountPaid">Montant payé (F CFA)</Label>
            <Input
              id="amountPaid"
              name="amountPaid"
              inputMode="numeric"
              defaultValue={values.amountPaid}
              placeholder="Par exemple 4000"
              autoComplete="off"
              readOnly={locked}
              aria-invalid={Boolean(errors.amountPaid)}
            />
            <p className="text-ink-faint text-xs">
              Nécessaire pour faire un reçu.
            </p>
            <FieldError message={errors.amountPaid?.[0]} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="servedOn">Date du paiement</Label>
            <Input
              id="servedOn"
              name="servedOn"
              type="date"
              value={servedOn}
              onChange={(event) => setServedOn(event.target.value)}
              max={today}
              required
              readOnly={locked}
              aria-invalid={Boolean(errors.servedOn)}
            />
            <p className="text-ink-faint text-xs">
              {servedOn === today ? (
                "Aujourd'hui, par défaut. Changez-la si le paiement date d'un autre jour."
              ) : locked ? (
                `Le ${formatDate(servedOn)}.`
              ) : (
                <>
                  Le {formatDate(servedOn)}.{" "}
                  <button
                    type="button"
                    onClick={() => setServedOn(today)}
                    className="text-brand-text font-medium underline underline-offset-2"
                  >
                    Remettre aujourd&apos;hui
                  </button>
                </>
              )}
            </p>
            <FieldError message={errors.servedOn?.[0]} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="notes">Note (facultative)</Label>
          <Textarea
            id="notes"
            name="notes"
            rows={3}
            defaultValue={values.notes}
            maxLength={1000}
            placeholder="Visible de vous et du propriétaire"
            aria-invalid={Boolean(errors.notes)}
          />
          <FieldError message={errors.notes?.[0]} />
        </div>
      </fieldset>

      {showEmailBox ? (
        <label className="border-line flex items-start gap-3 rounded-lg border p-4 text-sm">
          <input
            type="checkbox"
            name="sendEmail"
            defaultChecked
            className="mt-0.5 size-5 shrink-0"
          />
          <span>
            <span className="text-ink font-medium">
              Envoyer l&apos;e-mail de confirmation au client
            </span>
            <span className="text-ink-faint mt-0.5 block text-xs">
              Il récapitule son service et présente nos autres services.
            </span>
          </span>
        </label>
      ) : null}

      {state && !state.ok ? (
        <div
          role="alert"
          className="border-danger bg-danger-bg text-danger-text rounded-lg border px-4 py-3 text-sm"
        >
          <p>{state.message}</p>
          {state.duplicates && state.duplicates.length > 0 ? (
            <>
              <ul className="mt-2 list-disc pl-5 text-[0.8125rem]">
                {state.duplicates.map((duplicate) => (
                  <li
                    key={`${duplicate.name}-${duplicate.servedOn}-${duplicate.service}`}
                  >
                    {duplicate.name} — {duplicate.service} (
                    {formatDate(duplicate.servedOn)})
                  </li>
                ))}
              </ul>
              <Button
                type="submit"
                name="allowDuplicate"
                value="on"
                variant="outline"
                size="sm"
                className="mt-3"
              >
                Enregistrer quand même
              </Button>
            </>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Submit>
          {mode === "create"
            ? "Enregistrer le client"
            : "Enregistrer les modifications"}
        </Submit>
        <Link
          href={cancelHref}
          className="text-ink-soft hover:text-brand-text inline-flex min-h-11 items-center px-2 text-sm underline underline-offset-4"
        >
          Annuler
        </Link>
      </div>
    </Form>
  );
}
