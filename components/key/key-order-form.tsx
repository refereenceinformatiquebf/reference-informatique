"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Form } from "@/components/ui/form";
import { Honeypot } from "@/components/ui/honeypot";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { IconFleche, IconWhatsapp } from "@/components/icons";
import {
  submitKeyOrderAction,
  type KeyOrderState,
} from "@/lib/actions/key-order";
import { formatPrice } from "@/lib/format";
import { whatsappLink } from "@/lib/site";
import { OTHER_CITY } from "@/lib/key-order/city";
import { cn } from "@/lib/utils";

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      size="lg"
      disabled={pending}
      className="font-display min-h-14 w-full text-base"
    >
      {pending ? "Envoi en cours…" : label}
      {pending ? null : <IconFleche size={18} />}
    </Button>
  );
}

const WISH_OPTIONS = [
  { value: "asap", label: "Le plus tôt possible" },
  { value: "date", label: "Un jour précis" },
] as const;

/**
 * Formulaire de commande de la clé : nom, prénom, numéro WhatsApp, ville, lieu de livraison, jour
 * voulu, nombre de clés, e-mail (facultatif). Les valeurs saisies restent à l'écran en cas d'erreur ;
 * toutes les règles sont refaites côté serveur (lib/actions/key-order.ts).
 */
export function KeyOrderForm({
  unitPrice,
  maxQuantity,
  bounds,
  cities,
  submitLabel,
  legal,
}: {
  unitPrice: number;
  maxQuantity: number;
  /** Premier et dernier jour de livraison possibles (AAAA-MM-JJ), calculés côté serveur. */
  bounds: { min: string; max: string };
  cities: readonly string[];
  submitLabel: string;
  legal: string;
}) {
  const [state, action] = useActionState<KeyOrderState, FormData>(
    submitKeyOrderAction,
    undefined,
  );
  const [city, setCity] = useState("");
  const [when, setWhen] = useState<"asap" | "date">("asap");
  const [quantity, setQuantity] = useState(1);
  const formRef = useRef<HTMLFormElement>(null);
  const errors = state?.fieldErrors ?? {};

  // Après une erreur, le curseur va au premier champ à corriger (sur téléphone, il est souvent hors de l'écran).
  useEffect(() => {
    if (!state?.fieldErrors) return;
    formRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [state]);

  const bad = (field: keyof typeof errors) => !!errors[field]?.length;

  return (
    <Form
      ref={formRef}
      action={action}
      className="relative flex flex-col gap-5"
    >
      <Honeypot />

      {state?.error ? (
        <div
          role="alert"
          className="border-danger bg-danger-bg text-danger-text rounded-lg border p-4 text-sm leading-relaxed"
        >
          <p>{state.error}</p>
          <a
            href={whatsappLink(
              "Bonjour, je voulais commander la Clé de Formations Complètes mais le formulaire ne passe pas.",
            )}
            className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4"
          >
            <IconWhatsapp size={18} />
            Commander par WhatsApp
          </a>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="key-firstName">Prénom</Label>
          <Input
            id="key-firstName"
            name="firstName"
            autoComplete="given-name"
            required
            maxLength={60}
            aria-invalid={bad("firstName")}
          />
          <FieldError message={errors.firstName?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="key-lastName">Nom</Label>
          <Input
            id="key-lastName"
            name="lastName"
            autoComplete="family-name"
            required
            maxLength={60}
            aria-invalid={bad("lastName")}
          />
          <FieldError message={errors.lastName?.[0]} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="key-phone">Votre numéro WhatsApp</Label>
        <div className="flex min-w-0 gap-2">
          <span
            aria-hidden
            className="border-line-strong bg-paper-raised text-ink-soft flex min-h-11 shrink-0 items-center rounded-md border px-3.5 text-sm font-medium"
          >
            +226
          </span>
          <Input
            id="key-phone"
            name="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="70 12 34 56"
            required
            maxLength={20}
            aria-invalid={bad("phone")}
            aria-describedby="key-phone-aide"
            className="min-w-0"
          />
        </div>
        <p id="key-phone-aide" className="text-ink-faint text-xs">
          C&apos;est sur ce numéro que nous vous écrivons pour confirmer.
        </p>
        <FieldError message={errors.phone?.[0]} />
      </div>

      <div
        className={cn(
          "grid grid-cols-1 gap-5",
          city === OTHER_CITY && "sm:grid-cols-2",
        )}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="key-city">Ville</Label>
          <Select
            id="key-city"
            name="city"
            value={city}
            onChange={(event) => setCity(event.target.value)}
            required
            aria-invalid={bad("city")}
          >
            <option value="">Choisissez votre ville</option>
            {cities.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
          <FieldError message={errors.city?.[0]} />
        </div>
        {city === OTHER_CITY ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="key-otherCity">Nom de votre ville</Label>
            <Input
              id="key-otherCity"
              name="otherCity"
              required
              maxLength={60}
              autoComplete="address-level2"
            />
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="key-address">Lieu de livraison</Label>
        <Textarea
          id="key-address"
          name="address"
          rows={2}
          required
          maxLength={300}
          placeholder="Quartier et repère, par exemple : Cissin, près de la station"
          className="min-h-20"
          aria-invalid={bad("address")}
          autoComplete="street-address"
        />
        <FieldError message={errors.address?.[0]} />
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-ink text-sm font-medium">
          Quand voulez-vous être livré ?
        </legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {WISH_OPTIONS.map((option) => (
            <label
              key={option.value}
              className={cn(
                "border-line-strong flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-4 text-sm font-medium transition-colors",
                when === option.value
                  ? "border-brand bg-brand-50 text-brand-text"
                  : "bg-paper text-ink hover:border-brand",
              )}
            >
              <input
                type="radio"
                name="when"
                value={option.value}
                checked={when === option.value}
                onChange={() => setWhen(option.value)}
                className="accent-brand size-4"
              />
              {option.label}
            </label>
          ))}
        </div>
        {when === "date" ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="key-date">Jour de livraison souhaité</Label>
            <Input
              id="key-date"
              name="date"
              type="date"
              min={bounds.min}
              max={bounds.max}
              required
              aria-invalid={bad("date")}
              className="sm:max-w-64"
            />
            <FieldError message={errors.date?.[0]} />
          </div>
        ) : null}
      </fieldset>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="key-quantity">Nombre de clés</Label>
          <Select
            id="key-quantity"
            name="quantity"
            value={quantity}
            onChange={(event) => setQuantity(Number(event.target.value))}
            aria-invalid={bad("quantity")}
          >
            {Array.from({ length: maxQuantity }, (_, index) => index + 1).map(
              (n) => (
                <option key={n} value={n}>
                  {n} clé{n > 1 ? "s" : ""}
                </option>
              ),
            )}
          </Select>
          <FieldError message={errors.quantity?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="key-email">E-mail (facultatif)</Label>
          <Input
            id="key-email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={200}
            aria-invalid={bad("email")}
          />
          <FieldError message={errors.email?.[0]} />
        </div>
      </div>

      <div className="border-line bg-paper-raised flex items-center justify-between gap-4 rounded-lg border px-4 py-3">
        <div className="min-w-0">
          <p className="text-ink-soft text-xs">
            Total à payer à la confirmation
          </p>
          <p className="text-ink-faint text-xs">Livraison gratuite</p>
        </div>
        <p className="font-display text-ink tabular text-[1.5rem] leading-none">
          {formatPrice(unitPrice * quantity)}
        </p>
      </div>

      <Submit label={submitLabel} />
      <p className="text-ink-faint text-center text-xs leading-relaxed">
        {legal}{" "}
        <a
          href="/conditions-generales"
          className="underline underline-offset-4"
        >
          Conditions
        </a>
        {" · "}
        <a
          href="/politique-de-confidentialite"
          className="underline underline-offset-4"
        >
          Confidentialité
        </a>
      </p>
    </Form>
  );
}
