"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { submitOrder, type OrderFormState } from "@/lib/actions/order";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { Select } from "@/components/ui/select";
import type { AfricanCountry } from "@/lib/phone";
import { formatPrice } from "@/lib/format";
import { MAX_KEY_QUANTITY } from "@/lib/validations/order";
import { suggestEmail } from "@/lib/checkout/rules";
import { FieldError } from "@/components/ui/field-error";
import { IconPaiement, IconWhatsapp } from "@/components/icons";
import { Form } from "@/components/ui/form";
import { Honeypot } from "@/components/ui/honeypot";

function Actions() {
  const { pending, data } = useFormStatus();
  const intent = data?.get("intent");
  return (
    <div className="flex flex-col gap-3">
      <Button
        type="submit"
        name="intent"
        value="online"
        size="lg"
        disabled={pending}
        className="w-full"
      >
        <IconPaiement size={18} />
        {pending && intent === "online"
          ? "Ouverture du paiement…"
          : "Payer en ligne maintenant"}
      </Button>
      <Button
        type="submit"
        name="intent"
        value="whatsapp"
        size="lg"
        variant="whatsapp"
        disabled={pending}
        className="w-full"
      >
        <IconWhatsapp size={18} />
        {pending && intent === "whatsapp"
          ? "Ouverture de WhatsApp…"
          : "Commander par WhatsApp"}
      </Button>
    </div>
  );
}

type Buyer = {
  /** Visiteur connecté : son email n'est pas modifiable ici. */
  email?: string;
  name?: string;
  phone?: string;
};

/**
 * Formulaire de commande, SANS compte obligatoire : nom, email (où part le
 * lien d'accès) et téléphone. Un visiteur connecté voit ses informations
 * déjà remplies. Pour une clé USB, il demande en plus l'adresse de livraison, et
 * le nom et le numéro burkinabè de la personne qui la reçoit quand on commande
 * pour un proche (obligatoire avec un numéro étranger).
 */
export function OrderForm({
  productSlug,
  needsShipping,
  phoneRequired,
  buyer,
  unitPrice,
  abroad = false,
  dialCountry,
}: {
  /** Visiteur hors du Burkina Faso, et indicatif de son pays. */
  abroad?: boolean;
  dialCountry?: AfricanCountry;
  productSlug: string;
  needsShipping: boolean;
  /** Le téléphone est indispensable (clé, remise manuelle) ou facultatif. */
  phoneRequired: boolean;
  buyer: Buyer;
  /** Prix d'une unité, pour l'affichage du total (le serveur recalcule). */
  unitPrice: number;
}) {
  const [state, action] = useActionState<OrderFormState, FormData>(
    submitOrder,
    undefined,
  );
  const [quantity, setQuantity] = useState(1);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState(buyer.phone ?? "");
  const [forRelative, setForRelative] = useState(false);
  // Un indicatif seul (pays choisi, rien saisi) n'est pas un numéro.
  const sentPhone = /^\+\d{1,3}$/.test(phone) ? "" : phone;
  const foreign = sentPhone === "" ? abroad : !sentPhone.startsWith("+226");
  const relative = needsShipping && (foreign || forRelative);
  const signedIn = Boolean(buyer.email);
  const hint = signedIn ? null : suggestEmail(email);
  const errors = state?.fieldErrors;

  return (
    <Form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="productSlug" value={productSlug} />
      <Honeypot />

      <fieldset className="flex min-w-0 flex-col gap-5">
        <legend className="font-display text-ink mb-1 text-[1.25rem] leading-tight">
          Vos coordonnées
        </legend>
        <p className="text-ink-soft text-sm leading-relaxed">
          {signedIn ? (
            <>
              Vous commandez avec votre compte{" "}
              <strong className="text-ink break-all">{buyer.email}</strong>.
            </>
          ) : (
            <>
              <strong className="text-ink">Aucun compte à créer.</strong> Votre
              lien d&apos;accès est envoyé à l&apos;email indiqué ci-dessous,
              dès que le paiement est confirmé.
            </>
          )}
        </p>

        <div className="grid grid-cols-1 gap-5">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="name">Nom complet</Label>
            <Input
              id="name"
              name="name"
              autoComplete="name"
              defaultValue={buyer.name}
              required
              aria-invalid={Boolean(errors?.name)}
            />
            <FieldError message={errors?.name?.[0]} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="phone">
              Téléphone (WhatsApp)
              {phoneRequired ? "" : " — facultatif"}
            </Label>
            <PhoneInput
              id="phone"
              value={phone}
              onChange={setPhone}
              defaultCountry={dialCountry}
              otherLabel="Autre"
              required={phoneRequired}
              aria-invalid={Boolean(errors?.phone)}
            />
            <input type="hidden" name="phone" value={sentPhone} />
            <FieldError message={errors?.phone?.[0]} />
          </div>
        </div>

        {signedIn ? null : (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Adresse email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="vous@exemple.com"
              required
              aria-invalid={Boolean(errors?.email)}
              aria-describedby="email-help"
            />
            <FieldError message={errors?.email?.[0]} />
            {hint ? (
              <p role="status" className="text-warning-text text-sm">
                Vouliez-vous écrire{" "}
                <button
                  type="button"
                  onClick={() => setEmail(hint)}
                  className="font-semibold underline underline-offset-4"
                >
                  {hint}
                </button>{" "}
                ?
              </p>
            ) : null}
            <p id="email-help" className="text-ink-faint text-xs">
              Vérifiez-la bien : c&apos;est là que vous recevez votre accès et
              votre reçu.
            </p>
          </div>
        )}
      </fieldset>

      {needsShipping ? (
        <fieldset className="flex min-w-0 flex-col gap-5">
          <legend className="font-display text-ink mb-1 text-[1.25rem] leading-tight">
            {relative
              ? "Où devons-nous livrer la clé ?"
              : "Où devons-nous vous livrer ?"}
          </legend>
          <p className="text-ink-soft text-sm leading-relaxed">
            La livraison est gratuite, au Burkina Faso uniquement. Ces
            informations servent seulement à remettre la clé.
          </p>

          {foreign ? (
            <p className="border-brand bg-brand-50 text-ink rounded-lg border px-4 py-3 text-sm leading-relaxed">
              Vous commandez depuis l&apos;étranger : indiquez qui reçoit la clé
              au Burkina Faso, puis payez en ligne.
              <input type="hidden" name="forWhom" value="relative" />
            </p>
          ) : (
            <label className="text-ink flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                name="forWhom"
                value="relative"
                checked={forRelative}
                onChange={(event) => setForRelative(event.target.checked)}
                className="accent-brand size-4"
              />
              Je commande pour un proche
            </label>
          )}

          {relative ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="recipientName">
                  Nom de la personne qui reçoit
                </Label>
                <Input
                  id="recipientName"
                  name="recipientName"
                  autoComplete="off"
                  required
                  maxLength={80}
                  aria-invalid={Boolean(errors?.recipientName)}
                />
                <FieldError message={errors?.recipientName?.[0]} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="recipientPhone">Son numéro au Burkina</Label>
                <div className="flex min-w-0 gap-2">
                  <span
                    aria-hidden
                    className="border-line-strong bg-paper-raised text-ink-soft flex min-h-11 shrink-0 items-center rounded-md border px-3 text-sm font-medium"
                  >
                    +226
                  </span>
                  <Input
                    id="recipientPhone"
                    name="recipientPhone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="70 12 34 56"
                    required
                    maxLength={20}
                    className="min-w-0"
                    aria-invalid={Boolean(errors?.recipientPhone)}
                  />
                </div>
                <FieldError message={errors?.recipientPhone?.[0]} />
              </div>
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5 sm:max-w-xs">
            <Label htmlFor="city">Ville</Label>
            <Input
              id="city"
              name="city"
              autoComplete="address-level2"
              required
              aria-invalid={Boolean(errors?.city)}
            />
            <FieldError message={errors?.city?.[0]} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="address">Quartier et repère</Label>
            <Textarea
              id="address"
              name="address"
              rows={3}
              required
              placeholder="Quartier, rue, un repère connu (station, école, marché…) ou « au bureau, à tel endroit »."
              aria-invalid={Boolean(errors?.address)}
            />
            <FieldError message={errors?.address?.[0]} />
          </div>

          <div className="flex flex-col gap-1.5 sm:max-w-xs">
            <Label htmlFor="quantity">Nombre de clés</Label>
            <Select
              id="quantity"
              name="quantity"
              value={quantity}
              onChange={(event) => setQuantity(Number(event.target.value))}
              aria-invalid={Boolean(errors?.quantity)}
            >
              {Array.from({ length: MAX_KEY_QUANTITY }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  {index + 1}
                </option>
              ))}
            </Select>
            <FieldError message={errors?.quantity?.[0]} />
            <p className="text-ink-soft text-sm">
              Total à payer :{" "}
              <strong className="text-ink tabular">
                {formatPrice(unitPrice * quantity)}
              </strong>
              {quantity > 1 ? " — livrées ensemble, à la même adresse." : ""}
            </p>
          </div>
        </fieldset>
      ) : null}

      {state?.error ? (
        <p
          role="alert"
          className="bg-danger-bg text-danger-text rounded-lg px-4 py-3 text-sm leading-relaxed"
        >
          {state.error}
        </p>
      ) : null}

      <Actions />
    </Form>
  );
}
