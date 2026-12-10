"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { isFocusPath } from "@/lib/focus";
import { hasOwnFrame } from "@/lib/own-frame";

/**
 * Cadre des pages : en-tête public, contenu, pied de page — sauf dans
 * l'administration et l'espace de l'assistant, qui ont leur propre cadre
 * (menu latéral + barre supérieure) et ne montrent ni l'en-tête ni le pied
 * de page du site (voir lib/own-frame.ts).
 *
 * Pages sans distraction (lib/focus.ts : pages de vente et formulaire de
 * commande) : ni bandeau d'annonce ni pied de page. L'en-tête, lui, se
 * verrouille tout seul (voir Header).
 */
export function ShellFrame({
  announcement,
  header,
  footer,
  children,
}: {
  announcement: ReactNode;
  header: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const focus = isFocusPath(pathname);
  // Administration ET espace de l'assistant : leur propre cadre, jamais deux en-têtes.
  if (hasOwnFrame(pathname)) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen flex-col">
      {/* Lien d'évitement — invisible tant qu'il n'a pas le focus clavier,
          permet de sauter la navigation répétée sur chaque page (Étape 18). */}
      <a
        href="#main-content"
        className="bg-brand fixed -top-full left-3 z-[100] rounded-md px-4 py-2 text-sm font-semibold text-white transition-[top] focus:top-3 focus:left-3"
      >
        Aller au contenu principal
      </a>
      {focus ? null : announcement}
      {header}
      <main id="main-content" className="flex-1">
        {children}
      </main>
      {focus ? null : footer}
    </div>
  );
}
