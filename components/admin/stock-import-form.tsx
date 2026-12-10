"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ImportState } from "@/lib/actions/admin/stock";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Import…" : "Ajouter au stock"}
    </Button>
  );
}

/**
 * Import par texte collé : une valeur par ligne (codes à 4 chiffres, licences en ligne et hors ligne
 * mélangés si besoin). Le type est reconnu à la forme ; les doublons sont ignorés, jamais écrasés.
 */
export function StockImportForm({
  action,
}: {
  action: (state: ImportState, formData: FormData) => Promise<ImportState>;
}) {
  const [state, formAction] = useActionState<ImportState, FormData>(
    action,
    undefined,
  );
  return (
    <Form
      action={formAction}
      clearOnSuccess={state?.ok === true}
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="values">Valeurs à ajouter</Label>
        <Textarea
          id="values"
          name="values"
          rows={6}
          required
          spellCheck={false}
          autoComplete="off"
          placeholder={
            "6653\n1743\nEXPERT-DU-NUMERIQUE-XXXXX-XXXXX\nEXPERT-XXXXX-XXXXX-XXXXX"
          }
          className="font-mono text-sm"
        />
        <p className="text-ink-faint text-xs">
          Une valeur par ligne. Le type est reconnu automatiquement. Une valeur
          déjà connue est ignorée.
        </p>
      </div>
      <div className="flex flex-col gap-1.5 sm:max-w-xs">
        <Label htmlFor="lot">Lot (facultatif)</Label>
        <Input
          id="lot"
          name="lot"
          maxLength={60}
          placeholder="Par exemple : Lot mixte 3"
        />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Submit />
        {state ? (
          <p
            role={state.ok ? "status" : "alert"}
            className={`text-sm ${state.ok ? "text-success-text" : "text-danger-text"}`}
          >
            {state.message}
          </p>
        ) : null}
      </div>
      {state?.invalid && state.invalid.length > 0 ? (
        <ul className="text-ink-soft list-disc pl-5 text-xs">
          {state.invalid.map((item, index) => (
            <li key={`${item.raw}-${index}`}>
              « {item.raw} » : {item.reason}
            </li>
          ))}
        </ul>
      ) : null}
    </Form>
  );
}
