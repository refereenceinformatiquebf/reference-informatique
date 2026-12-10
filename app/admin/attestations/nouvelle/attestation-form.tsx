"use client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createAttestationAction,
  updateAttestationAction,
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

/** Les valeurs actuelles d'une attestation que l'on corrige. */
export type AttestationFormValues = {
  id: string;
  productSlug: string;
  fullName: string;
  email: string;
  formation: string;
  duration: string;
  /** Un point abordé par ligne. */
  topics: string;
  startDate: string;
  endDate: string;
  issuedOn: string;
};

function Submit({ editing }: { editing: boolean }) {
  const { pending } = useFormStatus();
  const label = editing
    ? "Enregistrer les corrections"
    : "Délivrer l'attestation";
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Enregistrement…" : label}
    </Button>
  );
}

export function AttestationForm({
  products,
  today,
  edit,
}: {
  products: AttestationProductOption[];
  /** Date du jour (AAAA-MM-JJ), calculée côté serveur : pas d'écart d'hydratation. */
  today: string;
  /** Présent : on corrige cette attestation au lieu d'en créer une. */
  edit?: AttestationFormValues;
}) {
  const router = useRouter();
  const editing = !!edit;
  const [state, action] = useActionState<AttestationFormState, FormData>(
    editing ? updateAttestationAction : createAttestationAction,
    undefined,
  );
  const [productSlug, setProductSlug] = useState(edit?.productSlug ?? "");
  const [formation, setFormation] = useState(edit?.formation ?? "");
  const [topics, setTopics] = useState(edit?.topics ?? "");
  const [fullName, setFullName] = useState(edit?.fullName ?? "");
  const [email, setEmail] = useState(edit?.email ?? "");

  // Après une création, on ouvre la fiche ; après une correction, le résultat reste affiché ici.
  useEffect(() => {
    if (!editing && state?.ok && state.attestationId)
      router.push(`/admin/attestations/${state.attestationId}`);
  }, [state, router, editing]);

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
      {edit ? (
        <input type="hidden" name="attestationId" value={edit.id} />
      ) : null}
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
          <Input
            id="startDate"
            name="startDate"
            type="date"
            defaultValue={edit?.startDate}
            required
          />
          <FieldError message={errors.startDate?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="endDate">Fin de la formation</Label>
          <Input
            id="endDate"
            name="endDate"
            type="date"
            defaultValue={edit?.endDate}
            required
          />
          <FieldError message={errors.endDate?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="issuedOn">Date de délivrance</Label>
          <Input
            id="issuedOn"
            name="issuedOn"
            type="date"
            defaultValue={edit?.issuedOn ?? today}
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
          defaultValue={edit?.duration}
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
          defaultChecked={!editing}
          className="accent-brand h-4 w-4"
        />
        {editing
          ? "Envoyer la version corrigée par e-mail"
          : "Envoyer l'attestation par e-mail (si une adresse est indiquée)"}
      </label>

      {state && !state.ok ? <FieldError message={state.message} /> : null}
      {edit && state?.ok ? (
        <p
          role="status"
          className="bg-success-bg text-success-text rounded-md px-3 py-2.5 text-sm"
        >
          {state.message}{" "}
          <Link
            href={`/admin/attestations/${edit.id}`}
            className="font-semibold underline underline-offset-4"
          >
            Voir l&apos;attestation
          </Link>
        </p>
      ) : null}
      <div>
        <Submit editing={editing} />
      </div>
    </Form>
  );
}
