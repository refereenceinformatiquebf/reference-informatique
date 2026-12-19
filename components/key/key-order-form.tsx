"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Form } from "@/components/ui/form";
import { Honeypot } from "@/components/ui/honeypot";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { IconFleche, IconWhatsapp } from "@/components/icons";
import {
  submitKeyOrderAction,
  type KeyOrderState,
} from "@/lib/actions/key-order";
import { formatPrice } from "@/lib/format";
import { whatsappLink } from "@/lib/site";
import { PAYMENT } from "@/lib/key-order/copy";
import { OTHER_CITY, isOuagadougou } from "@/lib/key-order/city";
import type { AfricanCountry } from "@/lib/phone";
import { cn } from "@/lib/utils";

function Submit({
  label,
  pendingLabel,
}: {
  label: string;
  pendingLabel: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      size="lg"
      disabled={pending}
      className="font-display min-h-14 w-full text-base"
    >
      {pending ? pendingLabel : label}
      {pending ? null : <IconFleche size={18} />}
    </Button>
  );
}

const WISH_OPTIONS = [
  { value: "asap", label: "Le plus tôt possible" },
  { value: "date", label: "Un jour précis" },
] as const;

const FOR_OPTIONS = [
  { value: "me", label: "Pour moi" },
  { value: "relative", label: "Pour un proche" },
] as const;

/** Une case à cocher en forme de carte (choix du jour, du paiement). */
function Choice({
  checked,
  children,
}: {
  checked: boolean;
  children: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        "border-line-strong flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 text-sm transition-colors",
        checked
          ? "border-brand bg-brand-50 text-brand-text"
          : "bg-paper text-ink hover:border-brand",
      )}
    >
      {children}
    </label>
  );
}

/**
 * Formulaire de commande de la clé : prénom, nom, numéro WhatsApp (avec indicatif), ville, lieu de
 * livraison, jour voulu, nombre de clés, e-mail. On peut commander pour soi ou pour un proche (nom et
 * numéro burkinabè de la personne qui reçoit) ; depuis l'étranger (numéro non burkinabè), c'est toujours
 * pour un proche et payé en ligne. Selon la ville : à Ouagadougou on LIVRE et le client choisit entre
 * payer à la livraison ou en ligne ; ailleurs on EXPÉDIE, après un paiement en ligne obligatoire. L'e-mail
 * n'est obligatoire que pour payer en ligne. Les valeurs saisies restent à l'écran en cas d'erreur ;
 * toutes les règles sont refaites côté serveur (lib/actions/key-order.ts).
 */
export function KeyOrderForm({
  unitPrice,
  maxQuantity,
  bounds,
  cities,
  submitLabel,
  legal,
  abroad = false,
  dialCountry,
}: {
  /** Visiteur hors du Burkina Faso : « pour un proche » et indicatif de son pays présélectionnés. */
  abroad?: boolean;
  dialCountry?: AfricanCountry;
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
  const [phone, setPhone] = useState("");
  const [forWhom, setForWhom] = useState<"me" | "relative">(
    abroad ? "relative" : "me",
  );
  const [city, setCity] = useState("");
  const [otherCity, setOtherCity] = useState("");
  const [when, setWhen] = useState<"asap" | "date">("asap");
  const [pay, setPay] = useState<"delivery" | "online">("delivery");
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

  // Ville réellement visée (« autre ville » tapée à la main comprise), puis mode de livraison et de paiement.
  const typedCity = (city === OTHER_CITY ? otherCity : city).trim();
  const known = typedCity !== "";
  const ouaga = known && isOuagadougou(typedCity);
  // Numéro non burkinabè : l'acheteur est à l'étranger (le serveur le redécide de la même façon).
  const foreign = phone === "" ? abroad : !phone.startsWith("+226");
  const relative = foreign || forWhom === "relative";
  const online = foreign || (known && (!ouaga || pay === "online"));
  const total = formatPrice(unitPrice * quantity);
  const where = ouaga || !known ? "livré" : "expédié";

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

      {foreign ? (
        <p className="border-brand bg-brand-50 text-ink rounded-lg border px-4 py-3 text-sm leading-relaxed">
          {PAYMENT.abroad}
        </p>
      ) : (
        <fieldset className="flex flex-col gap-3">
          <legend className="text-ink text-sm font-medium">
            Pour qui est la clé ?
          </legend>
          <div className="grid grid-cols-2 gap-3">
            {FOR_OPTIONS.map((option) => (
              <Choice key={option.value} checked={forWhom === option.value}>
                <input
                  type="radio"
                  name="forWhom"
                  value={option.value}
                  checked={forWhom === option.value}
                  onChange={() => setForWhom(option.value)}
                  className="accent-brand mt-0.5 size-4"
                />
                <span className="font-medium">{option.label}</span>
              </Choice>
            ))}
          </div>
        </fieldset>
      )}
      {foreign ? <input type="hidden" name="forWhom" value="relative" /> : null}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="key-firstName">
            {relative ? "Votre prénom" : "Prénom"}
          </Label>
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
          <Label htmlFor="key-lastName">{relative ? "Votre nom" : "Nom"}</Label>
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
        <PhoneInput
          id="key-phone"
          value={phone}
          onChange={setPhone}
          defaultCountry={dialCountry}
          otherLabel="Autre"
          required
          aria-invalid={bad("phone")}
        />
        <input type="hidden" name="phone" value={phone} />
        <p className="text-ink-faint text-xs">
          C&apos;est sur ce numéro que nous vous écrivons pour confirmer.
        </p>
        <FieldError message={errors.phone?.[0]} />
      </div>

      {relative ? (
        <fieldset className="border-line bg-paper-raised flex min-w-0 flex-col gap-4 rounded-xl border p-4 sm:p-5">
          <legend className="text-ink float-left mb-1 w-full text-sm font-semibold">
            La personne qui reçoit la clé au Burkina Faso
          </legend>
          <div className="clear-both grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="key-recipientName">Son nom et prénom</Label>
              <Input
                id="key-recipientName"
                name="recipientName"
                autoComplete="off"
                required
                maxLength={80}
                className="bg-paper"
                aria-invalid={bad("recipientName")}
              />
              <FieldError message={errors.recipientName?.[0]} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="key-recipientPhone">Son numéro au Burkina</Label>
              <div className="flex min-w-0 gap-2">
                <span
                  aria-hidden
                  className="border-line-strong bg-paper text-ink-soft flex min-h-11 shrink-0 items-center rounded-md border px-3 text-sm font-medium"
                >
                  +226
                </span>
                <Input
                  id="key-recipientPhone"
                  name="recipientPhone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="70 12 34 56"
                  required
                  maxLength={20}
                  className="bg-paper min-w-0"
                  aria-invalid={bad("recipientPhone")}
                />
              </div>
              <FieldError message={errors.recipientPhone?.[0]} />
            </div>
          </div>
          <p className="text-ink-faint text-xs">
            C&apos;est ce numéro que nous appelons pour lui remettre la clé.
          </p>
        </fieldset>
      ) : null}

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
              value={otherCity}
              onChange={(event) => setOtherCity(event.target.value)}
              required
              maxLength={60}
              autoComplete="address-level2"
            />
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="key-address">
          {relative ? "Son lieu de livraison" : "Lieu de livraison"}
        </Label>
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

      {/* Livraison à Ouagadougou (paiement au choix) ou expédition (paiement en ligne obligatoire). */}
      {!known ? (
        <p className="text-ink-soft border-line bg-paper-raised rounded-lg border px-4 py-3 text-sm">
          {PAYMENT.chooseCity}
        </p>
      ) : foreign ? (
        <div className="border-brand bg-brand-50 text-ink rounded-lg border px-4 py-3 text-sm leading-relaxed">
          <input type="hidden" name="pay" value="online" />
          <p className="font-semibold">
            {ouaga ? PAYMENT.livraisonTitle : PAYMENT.expedition(typedCity)}
          </p>
          <p className="text-ink-soft mt-1">{PAYMENT.onlineHint}</p>
        </div>
      ) : ouaga ? (
        <fieldset className="flex flex-col gap-3">
          <legend className="text-ink text-sm font-medium">
            {PAYMENT.livraisonTitle} : comment voulez-vous payer ?
          </legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Choice checked={pay === "delivery"}>
              <input
                type="radio"
                name="pay"
                value="delivery"
                checked={pay === "delivery"}
                onChange={() => setPay("delivery")}
                className="accent-brand mt-0.5 size-4"
              />
              <span className="min-w-0">
                <span className="block font-semibold">{PAYMENT.delivery}</span>
                <span className="text-ink-soft mt-0.5 block text-[0.8125rem] font-normal">
                  {relative
                    ? PAYMENT.deliveryHintRelative
                    : PAYMENT.deliveryHint}
                </span>
              </span>
            </Choice>
            <Choice checked={pay === "online"}>
              <input
                type="radio"
                name="pay"
                value="online"
                checked={pay === "online"}
                onChange={() => setPay("online")}
                className="accent-brand mt-0.5 size-4"
              />
              <span className="min-w-0">
                <span className="block font-semibold">{PAYMENT.online}</span>
                <span className="text-ink-soft mt-0.5 block text-[0.8125rem] font-normal">
                  {PAYMENT.onlineHint}
                </span>
              </span>
            </Choice>
          </div>
        </fieldset>
      ) : (
        <div className="border-brand bg-brand-50 text-ink rounded-lg border px-4 py-3 text-sm leading-relaxed">
          <input type="hidden" name="pay" value="online" />
          <p className="font-semibold">{PAYMENT.expedition(typedCity)}</p>
          <p className="text-ink-soft mt-1">{PAYMENT.onlineHint}</p>
        </div>
      )}

      <fieldset className="flex flex-col gap-3">
        <legend className="text-ink text-sm font-medium">
          {relative
            ? "Quand faut-il remettre la clé ?"
            : where === "livré"
              ? "Quand voulez-vous être livré ?"
              : "Quand souhaitez-vous recevoir votre clé ?"}
        </legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {WISH_OPTIONS.map((option) => (
            <Choice key={option.value} checked={when === option.value}>
              <input
                type="radio"
                name="when"
                value={option.value}
                checked={when === option.value}
                onChange={() => setWhen(option.value)}
                className="accent-brand mt-0.5 size-4"
              />
              <span className="font-medium">{option.label}</span>
            </Choice>
          ))}
        </div>
        {when === "date" ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="key-date">Jour souhaité</Label>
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
          <Label htmlFor="key-email">
            {online ? PAYMENT.emailOnline : PAYMENT.emailOptional}
          </Label>
          <Input
            id="key-email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={200}
            required={online}
            aria-invalid={bad("email")}
          />
          <FieldError message={errors.email?.[0]} />
        </div>
      </div>

      <div className="border-line bg-paper-raised flex items-center justify-between gap-4 rounded-lg border px-4 py-3">
        <div className="min-w-0">
          <p className="text-ink-soft text-xs">
            {online
              ? PAYMENT.totalNow
              : relative
                ? PAYMENT.totalRelative
                : PAYMENT.totalDelivery}
          </p>
          <p className="text-ink-faint text-xs">
            {where === "livré" ? "Livraison gratuite" : "Expédition gratuite"}
          </p>
        </div>
        <p className="font-display text-ink tabular text-[1.5rem] leading-none">
          {total}
        </p>
      </div>

      <Submit
        label={online ? `Payer ${total} en ligne` : submitLabel}
        pendingLabel={online ? "Ouverture du paiement…" : "Envoi en cours…"}
      />
      <p className="text-ink-faint text-center text-xs leading-relaxed">
        {online
          ? PAYMENT.onlineHint
          : relative
            ? PAYMENT.deliveryHintRelative
            : PAYMENT.deliveryHint}{" "}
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
