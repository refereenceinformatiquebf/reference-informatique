"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useCurrentProfile } from "@/components/marketing/use-current-profile";
import { stopTestModeAction } from "@/lib/actions/test-mode";
import { TEST_COUNTRY_COOKIE, TEST_COUNTRY_ON } from "@/lib/auth/test-country";

const subscribe = () => () => {};
const readFlag = () =>
  document.cookie
    .split("; ")
    .some((part) => part === `${TEST_COUNTRY_COOKIE}=${TEST_COUNTRY_ON}`);

function Reminder() {
  const { profile } = useCurrentProfile();
  const pathname = usePathname();
  // Le serveur n'honore le cookie que pour un administrateur : sans lui, le mode n'est pas actif.
  if (profile?.role !== "ADMIN" || pathname.startsWith("/admin")) return null;

  return (
    <form
      action={stopTestModeAction}
      className="border-warning bg-warning-bg text-warning-text fixed bottom-24 left-3 z-[60] flex max-w-[calc(100vw-1.5rem)] items-center gap-3 rounded-lg border px-3 py-2 text-xs shadow-lg lg:bottom-4"
    >
      <span className="font-semibold">Mode test : vous êtes vu au Burkina</span>
      <button
        type="submit"
        className="bg-paper text-ink border-line-strong min-h-9 shrink-0 rounded-md border px-3 font-semibold"
      >
        Arrêter
      </button>
    </form>
  );
}

/**
 * Rappel visible tant que le mode test du propriétaire est actif : on ne doit pas oublier qu'on se voit
 * « au Burkina » alors qu'on ne l'est pas. Lit le cookie dans le navigateur (aucune lecture de session
 * côté serveur : le cadre du site doit rester statique, voir components/shell.tsx). Sans le cookie, il ne
 * rend rien et ne fait aucun appel : un visiteur ordinaire ne paie rien de plus. Jamais dans
 * l'administration, qui a sa propre page de réglage.
 */
export function TestModeBanner() {
  const flagged = useSyncExternalStore(subscribe, readFlag, () => false);
  return flagged ? <Reminder /> : null;
}
