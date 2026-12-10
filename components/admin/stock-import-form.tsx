"use client";

import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ImportState } from "@/lib/actions/admin/stock";
import {
  KIND_LABELS,
  STOCK_KINDS,
  parseImportText,
  type StockKind,
} from "@/lib/stock/rules";

/** « 2 codes 4 chiffres », « 1 licence en ligne » : le pluriel porte sur le premier mot. */
function countLabel(kind: StockKind, count: number): string {
  const short = KIND_LABELS[kind].short.toLowerCase();
  return `${count} ${count > 1 ? short.replace(/^(\S+)/, "$1s") : short}`;
}

function Submit({ count }: { count: number }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || count === 0}>
      {pending
        ? "Import…"
        : count > 0
          ? `Ajouter ${count} valeur${count > 1 ? "s" : ""} au stock`
          : "Ajouter au stock"}
    </Button>
  );
}

/**
 * Import par texte collé : une valeur par ligne (codes à 4 chiffres, licences en ligne et hors ligne
 * mélangés si besoin). Le type est reconnu à la forme ; les doublons sont ignorés, jamais écrasés.
 *
 * Un APERÇU EN DIRECT (mêmes règles que le serveur, qui revérifie tout) montre ce qui va être
 * ajouté avant le clic : utile surtout si l'on copie le texte d'un PDF, où un nombre à 4 chiffres
 * qui n'est pas un code (une année) serait sinon pris pour un code sans que personne ne le voie.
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
  const [text, setText] = useState("");
  const report = useMemo(() => parseImportText(text), [text]);
  const perKind = STOCK_KINDS.map((kind) => ({
    kind,
    count: report.items.filter((item) => item.kind === kind).length,
  })).filter((entry) => entry.count > 0);

  // Champ vidé quand l'import réussit : état ajusté pendant le rendu (pas dans un effet).
  const [handled, setHandled] = useState<ImportState>(undefined);
  if (state !== handled) {
    setHandled(state);
    if (state?.ok) setText("");
  }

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
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={
            "6653\n1743\nEXPERT-DU-NUMERIQUE-XXXXX-XXXXX\nEXPERT-XXXXX-XXXXX-XXXXX"
          }
          className="font-mono text-sm"
        />
        <p className="text-ink-faint text-xs">
          Une valeur par ligne. Le type est reconnu automatiquement. Une valeur
          déjà connue est ignorée. Si vous copiez le texte d&apos;un PDF,
          vérifiez le nombre annoncé ci-dessous : une année (2026) ou un montant
          à 4 chiffres serait pris pour un code.
        </p>
      </div>

      {text.trim() ? (
        <div
          aria-live="polite"
          className="border-line bg-paper-raised flex flex-col gap-2 rounded-xl border p-3 text-sm"
        >
          {perKind.length > 0 ? (
            <p className="text-ink font-medium">
              Aperçu avant ajout :{" "}
              {perKind
                .map((entry) => countLabel(entry.kind, entry.count))
                .join(" · ")}
            </p>
          ) : (
            <p className="text-danger-text font-medium">
              Aucune valeur reconnue pour l&apos;instant.
            </p>
          )}
          {report.duplicates.length > 0 ? (
            <p className="text-ink-soft text-xs">
              {report.duplicates.length} valeur
              {report.duplicates.length > 1 ? "s" : ""} en double dans votre
              liste (comptée{report.duplicates.length > 1 ? "s" : ""} une seule
              fois).
            </p>
          ) : null}
          {report.invalid.length > 0 ? (
            <p className="text-warning-text text-xs">
              {report.invalid.length} élément
              {report.invalid.length > 1 ? "s" : ""} non reconnu
              {report.invalid.length > 1 ? "s" : ""}, ignoré
              {report.invalid.length > 1 ? "s" : ""} :{" "}
              {report.invalid
                .slice(0, 5)
                .map((item) => `« ${item.raw} »`)
                .join(", ")}
              {report.invalid.length > 5 ? "…" : ""}
            </p>
          ) : null}
          {report.items.length > 0 ? (
            <details>
              <summary className="text-brand-text cursor-pointer text-xs font-medium">
                Voir les {report.items.length} valeurs reconnues
              </summary>
              <ul className="text-ink-soft mt-2 max-h-48 overflow-auto font-mono text-xs">
                {report.items.map((item) => (
                  <li key={`${item.kind}-${item.value}`}>
                    {item.value}{" "}
                    <span className="text-ink-faint font-sans">
                      — {KIND_LABELS[item.kind].short}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-1.5 sm:max-w-xs">
        <Label htmlFor="lot">Lot (facultatif)</Label>
        <Input
          id="lot"
          name="lot"
          maxLength={60}
          placeholder="Par exemple : Lot mixte 4"
        />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Submit count={report.items.length} />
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
