"use client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import {
  createAttestationAction,
  type AttestationFormState,
} from "@/lib/actions/admin/attestations";
import type { AttestationProductOption } from "@/lib/attestations/defaults";
import { hasUnprintableChars } from "@/lib/attestations/model";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/ui/field-error";
import { Form } from "@/components/ui/form";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Création…" : "Délivrer l'attestation"}
    </Button>
  );
}

export function AttestationForm({
  products,
  today,
}: {
  products: AttestationProductOption[];
  /** Date du jour (AAAA-MM-JJ), calculée côté serveur : pas d'écart d'hydratation. */
  today: string;
}) {
  const router = useRouter();
  const [state, action] = useActionState<AttestationFormState, FormData>(
    createAttestationAction,
    undefined,
  );
  const [productSlug, setProductSlug] = useState("");
  const [formation, setFormation] = useState("");
  const [topics, setTopics] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    if (state?.ok && state.attestationId)
      router.push(`/admin/attestations/${state.attestationId}`);
  }, [state, router]);

  function chooseProduct(slug: string) {
    setProductSlug(slug);
    const product = products.find((item) => item.slug === slug);
    if (product) {
      setFormation(product.formation);
      setTopics(product.topics.join("\n"));
    }
  }

  const unprintable =
    hasUnprintableChars(fullName) ||
    hasUnprintableChars(formation) ||
    hasUnprintableChars(topics);
  const errors = state?.errors ?? {};

  return (
    <Form action={action} className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="fullName">Nom complet du participant</Label>
          <Input
            id="fullName"
            name="fullName"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            autoComplete="off"
            required
          />
          <FieldError message={errors.fullName?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">E-mail (facultatif)</Label>
          <Input
            id="email"
            name="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="off"
          />
          <p className="text-ink-faint text-xs">
            Sert à envoyer l&apos;attestation, et à la rattacher à son compte
            s&apos;il en a un.
          </p>
          <FieldError message={errors.email?.[0]} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="productSlug">Formation du catalogue (facultatif)</Label>
        <Select
          id="productSlug"
          name="productSlug"
          value={productSlug}
          onChange={(event) => chooseProduct(event.target.value)}
        >
          <option value="">— Saisie libre —</option>
          {products.map((product) => (
            <option key={product.slug} value={product.slug}>
              {product.formation}
            </option>
          ))}
        </Select>
        <p className="text-ink-faint text-xs">
          Choisir une formation remplit l&apos;intitulé et les points abordés ;
          tout reste modifiable.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="formation">Intitulé de la formation</Label>
        <Input
          id="formation"
          name="formation"
          value={formation}
          onChange={(event) => setFormation(event.target.value)}
          placeholder="Excel de A à Z"
          required
        />
        <FieldError message={errors.formation?.[0]} />
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="startDate">Début de la formation</Label>
          <Input id="startDate" name="startDate" type="date" required />
          <FieldError message={errors.startDate?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="endDate">Fin de la formation</Label>
          <Input id="endDate" name="endDate" type="date" required />
          <FieldError message={errors.endDate?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="issuedOn">Date de délivrance</Label>
          <Input
            id="issuedOn"
            name="issuedOn"
            type="date"
            defaultValue={today}
            required
          />
          <FieldError message={errors.issuedOn?.[0]} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="duration">Durée (facultatif)</Label>
        <Input
          id="duration"
          name="duration"
          placeholder="20 heures"
          maxLength={120}
        />
        <FieldError message={errors.duration?.[0]} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="topics">
          Points abordés (facultatif, un par ligne, 8 au maximum)
        </Label>
        <Textarea
          id="topics"
          name="topics"
          rows={6}
          value={topics}
          onChange={(event) => setTopics(event.target.value)}
        />
        <FieldError message={errors.topics?.[0]} />
      </div>

      {unprintable ? (
        <p
          role="status"
          className="bg-warning-bg text-warning-text rounded-md px-3 py-2.5 text-sm"
        >
          Certains caractères (lettres arabes, emojis…) ne peuvent pas être
          écrits dans le PDF : ils seront retirés. Le reste du texte est
          conservé.
        </p>
      ) : null}

      <label className="text-ink flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="send"
          defaultChecked
          className="accent-brand h-4 w-4"
        />
        Envoyer l&apos;attestation par e-mail (si une adresse est indiquée)
      </label>

      {state && !state.ok ? <FieldError message={state.message} /> : null}
      <div>
        <Submit />
      </div>
    </Form>
  );
}
