"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { addAssistantAction } from "@/lib/actions/admin/team";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ActionResult } from "@/lib/admin/action";
import { Form } from "@/components/ui/form";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" variant="primary" disabled={pending}>
      {pending ? "Ajout…" : "Ajouter comme assistant"}
    </Button>
  );
}

export function AddAssistantForm() {
  const [state, action] = useActionState<ActionResult, FormData>(
    addAssistantAction,
    undefined,
  );
  return (
    <Form
      clearOnSuccess={state?.ok === true}
      action={action}
      className="flex max-w-xl flex-col gap-4"
    >
      <p className="text-ink-soft text-sm leading-relaxed">
        L&apos;assistant voit uniquement les commandes à relancer et celles
        qu&apos;il crée lui-même. Il peut noter qu&apos;un client l&apos;a payé
        (vous êtes prévenu, avec le motif), mais il ne voit ni les ventes, ni
        les clients, ni les statistiques. Si la personne n&apos;a pas de compte,
        il est créé : elle se connecte ensuite avec cette adresse (lien reçu par
        e-mail). Un assistant n&apos;a plus accès à son propre espace client :
        utilisez une adresse dédiée au travail.
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="assistant-email">Adresse e-mail</Label>
          <Input id="assistant-email" name="email" type="email" required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="assistant-name">Nom (facultatif)</Label>
          <Input id="assistant-name" name="name" maxLength={100} />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Submit />
        {state ? (
          <p
            role={state.ok ? "status" : "alert"}
            className={`text-xs ${state.ok ? "text-success-text" : "text-danger-text"}`}
          >
            {state.message}
          </p>
        ) : null}
      </div>
    </Form>
  );
}
