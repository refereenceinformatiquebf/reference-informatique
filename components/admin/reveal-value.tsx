"use client";

import { useState } from "react";

/** Valeur masquée par défaut ; un clic la montre (réservé à l'écran du propriétaire). */
export function RevealValue({
  masked,
  value,
}: {
  masked: string;
  value: string;
}) {
  const [shown, setShown] = useState(false);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="tabular font-mono text-[0.8125rem] break-all">
        {shown ? value : masked}
      </span>
      <button
        type="button"
        onClick={() => setShown((current) => !current)}
        className="text-brand-text min-h-8 text-xs font-medium underline underline-offset-4"
        aria-pressed={shown}
      >
        {shown ? "Masquer" : "Afficher"}
      </button>
    </span>
  );
}
