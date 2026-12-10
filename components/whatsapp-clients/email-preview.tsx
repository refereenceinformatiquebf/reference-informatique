"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Aperçu EXACT du message envoyé au client (HTML rendu côté serveur par le même gabarit que
 * l'envoi réel), dans un cadre isolé : aucun script, aucune sortie du cadre.
 */
export function EmailPreview({
  title,
  subject,
  html,
  defaultOpen = false,
  className,
}: {
  title: string;
  subject: string;
  html: string;
  defaultOpen?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={cn("min-w-0", className)}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="text-brand-text inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4"
      >
        {open ? `Masquer : ${title}` : `Voir : ${title}`}
      </button>
      {open ? (
        <div className="mt-2">
          <p className="text-ink-soft mb-2 text-xs">
            Objet : <strong className="text-ink">{subject}</strong>
          </p>
          <iframe
            title={`Aperçu : ${title}`}
            srcDoc={html}
            sandbox=""
            className="border-line h-[560px] w-full rounded-lg border bg-white"
          />
        </div>
      ) : null}
    </div>
  );
}
