"use client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import {
  createAssistantOrderAction,
  type AssistantOrderState,
} from "@/lib/actions/assistant/orders";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/ui/field-error";
import { PhoneInput } from "@/components/ui/phone-input";
import { Form } from "@/components/ui/form";
import { formatPrice } from "@/lib/format";
import { MAX_KEY_QUANTITY } from "@/lib/validations/order";

export type AssistantProductOption = {
  slug: string;
  name: string;
  price: number;
  physical: boolean;
};

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Création…" : "Créer la commande"}
    </Button>
  );
}

export function AssistantOrderForm({
  products,
}: {
  products: AssistantProductOption[];
}) {
  const router = useRouter();
  const [state, action] = useActionState<AssistantOrderState, FormData>(
    createAssistantOrderAction,
    undefined,
  );
  const [slug, setSlug] = useState(products[0]?.slug ?? "");
  const [quantity, setQuantity] = useState(1);
  const [phone, setPhone] = useState("");
  const product = products.find((item) => item.slug === slug);
  const errors = state?.errors ?? {};

  useEffect(() => {
    if (state?.ok && state.reference) {
      router.push(`/assistant/commandes?cree=${state.reference}`);
    }
  }, [state, router]);

  return (
    <Form action={action} className="flex flex-col gap-5">
      <fieldset className="border-line flex flex-col gap-4 rounded-lg border p-4">
        <legend className="text-ink px-1 text-sm font-medium">Le client</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="clientName">Nom complet</Label>
            <Input
              id="clientName"
              name="clientName"
              autoComplete="off"
              required
            />
            <FieldError message={errors.clientName?.[0]} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="clientPhone-input">Téléphone (WhatsApp)</Label>
            <PhoneInput
              id="clientPhone-input"
              value={phone}
              onChange={setPhone}
              required
              aria-invalid={Boolean(errors.clientPhone)}
            />
            <input type="hidden" name="clientPhone" value={phone} />
            <FieldError message={errors.clientPhone?.[0]} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="clientEmail">Adresse e-mail</Label>
          <Input
            id="clientEmail"
            name="clientEmail"
            type="email"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
          />
          <p className="text-ink-faint text-xs">
            C&apos;est là que le client recevra son achat une fois le paiement
            validé. Un compte est créé s&apos;il n&apos;en a pas.
          </p>
          <FieldError message={errors.clientEmail?.[0]} />
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-[1fr_8rem]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="productSlug">Produit</Label>
          <Select
            id="productSlug"
            name="productSlug"
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
          >
            {products.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.name} — {formatPrice(item.price)}
              </option>
            ))}
          </Select>
          <FieldError message={errors.productSlug?.[0]} />
        </div>
        {product?.physical ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="quantity">Nombre de clés</Label>
            <Select
              id="quantity"
              name="quantity"
              value={quantity}
              onChange={(event) => setQuantity(Number(event.target.value))}
            >
              {Array.from({ length: MAX_KEY_QUANTITY }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  {index + 1}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
      </div>

      {product ? (
        <p className="text-ink-soft text-sm">
          Total à payer par le client :{" "}
          <strong className="text-ink tabular">
            {formatPrice(product.price * (product.physical ? quantity : 1))}
          </strong>{" "}
          (prix du catalogue).
        </p>
      ) : null}

      {product?.physical ? (
        <fieldset className="border-line flex flex-col gap-4 rounded-lg border p-4">
          <legend className="text-ink px-1 text-sm font-medium">
            Livraison de la clé
          </legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="city">Ville</Label>
              <Input id="city" name="city" required />
              <FieldError message={errors.city?.[0]} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="shippingPhone">Téléphone de livraison</Label>
              <Input
                id="shippingPhone"
                name="shippingPhone"
                type="tel"
                required
              />
              <FieldError message={errors.phone?.[0]} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="address">Quartier et repère</Label>
            <Textarea id="address" name="address" rows={3} required />
            <FieldError message={errors.address?.[0]} />
          </div>
        </fieldset>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="reason">Note pour le propriétaire (facultatif)</Label>
        <Textarea id="reason" name="reason" rows={2} maxLength={300} />
        <FieldError message={errors.reason?.[0]} />
      </div>

      {state && !state.ok ? <FieldError message={state.message} /> : null}
      <div>
        <Submit />
      </div>
    </Form>
  );
}
