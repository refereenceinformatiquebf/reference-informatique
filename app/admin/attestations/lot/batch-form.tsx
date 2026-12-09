"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  createAttestationBatchAction,
  type AttestationFormState,
} from "@/lib/actions/admin/attestations";
import { hasUnprintableChars } from "@/lib/attestations/model";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/ui/field-error";
import { Form } from "@/components/ui/form";

export type BatchBuyerRow = {
  profileId: string;
  name: string;
  email: string | null;
  paidOn: string | null;
  alreadyIssued: boolean;
};

function Submit({ count }: { count: number }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || count === 0}>
      {pending
        ? "Création…"
        : `Délivrer ${count} attestation${count > 1 ? "s" : ""}`}
    </Button>
  );
}

export function BatchForm({
  productId,
  formation: initialFormation,
  topics: initialTopics,
  buyers,
  today,
}: {
  productId: string;
  formation: string;
  topics: string[];
  buyers: BatchBuyerRow[];
  today: string;
}) {
  const [state, action] = useActionState<AttestationFormState, FormData>(
    createAttestationBatchAction,
    undefined,
  );
  const [selected, setSelected] = useState<Set<string>>(
    () =>
      new Set(
        buyers.filter((buyer) => !buyer.alreadyIssued).map((b) => b.profileId),
      ),
  );
  const [formation, setFormation] = useState(initialFormation);
  const [topics, setTopics] = useState(initialTopics.join("\n"));
  const errors = state?.errors ?? {};
  const available = buyers.filter((buyer) => !buyer.alreadyIssued);

  function toggle(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <Form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="productId" value={productId} />

      <fieldset className="border-line rounded-lg border p-4">
        <legend className="text-ink px-1 text-sm font-medium">
          Participants ({selected.size} sélectionné
          {selected.size > 1 ? "s" : ""} sur {available.length})
        </legend>
        {buyers.length === 0 ? (
          <p className="text-ink-soft text-sm">
            Personne n&apos;a encore acheté cette formation.
          </p>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap gap-3 text-sm">
              <button
                type="button"
                className="text-brand-text underline underline-offset-4"
                onClick={() =>
                  setSelected(new Set(available.map((b) => b.profileId)))
                }
              >
                Tout cocher
              </button>
              <button
                type="button"
                className="text-brand-text underline underline-offset-4"
                onClick={() => setSelected(new Set())}
              >
                Tout décocher
              </button>
            </div>
            <ul className="divide-line max-h-96 divide-y overflow-y-auto">
              {buyers.map((buyer) => (
                <li key={buyer.profileId}>
                  <label
                    className={`flex min-h-11 items-start gap-3 py-2.5 text-sm ${buyer.alreadyIssued ? "opacity-60" : ""}`}
                  >
                    <input
                      type="checkbox"
                      name="profileId"
                      value={buyer.profileId}
                      checked={selected.has(buyer.profileId)}
                      disabled={buyer.alreadyIssued}
                      onChange={(event) =>
                        toggle(buyer.profileId, event.target.checked)
                      }
                      className="accent-brand mt-0.5 h-4 w-4 shrink-0"
                    />
                    <span className="min-w-0">
                      <span className="text-ink block font-medium break-words">
                        {buyer.name}
                      </span>
                      <span className="text-ink-faint block text-xs break-all">
                        {buyer.email ?? "Pas d'e-mail"}
                        {buyer.paidOn ? ` · acheté le ${buyer.paidOn}` : ""}
                        {buyer.alreadyIssued
                          ? " · attestation déjà délivrée"
                          : ""}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="formation">Intitulé de la formation</Label>
        <Input
          id="formation"
          name="formation"
          value={formation}
          onChange={(event) => setFormation(event.target.value)}
          required
        />
        <FieldError message={errors.formation?.[0]} />
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="startDate">Début</Label>
          <Input id="startDate" name="startDate" type="date" required />
          <FieldError message={errors.startDate?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="endDate">Fin</Label>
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
        <Input id="duration" name="duration" placeholder="20 heures" />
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

      {hasUnprintableChars(formation) || hasUnprintableChars(topics) ? (
        <p
          role="status"
          className="bg-warning-bg text-warning-text rounded-md px-3 py-2.5 text-sm"
        >
          Certains caractères (lettres arabes, emojis…) ne peuvent pas être
          écrits dans le PDF : ils seront retirés.
        </p>
      ) : null}

      <label className="text-ink flex items-center gap-2 text-sm">
        <input type="checkbox" name="send" className="accent-brand h-4 w-4" />
        Envoyer chaque attestation par e-mail (aux participants qui ont une
        adresse)
      </label>

      {state ? (
        <p
          role={state.ok ? "status" : "alert"}
          className={
            state.ok
              ? "bg-success-bg text-success-text rounded-md px-3 py-2.5 text-sm"
              : "bg-danger-bg text-danger-text rounded-md px-3 py-2.5 text-sm"
          }
        >
          {state.message}
        </p>
      ) : null}
      <div>
        <Submit count={selected.size} />
      </div>
    </Form>
  );
}
