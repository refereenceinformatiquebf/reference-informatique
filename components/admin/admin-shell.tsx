"use client";

import { useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { SidebarBody } from "@/components/admin/admin-sidebar";
import { AdminTopbar } from "@/components/admin/admin-topbar";
import { IconCroix } from "@/components/icons";
import type { AdminAlert, AdminNavGroup, PaymentMode } from "@/lib/admin/nav";

export type { AdminNavGroup, AdminNavItem } from "@/lib/admin/nav";

/**
 * Cadre de l'administration (structure du tableau de bord SasPay, couleurs et
 * polices Boulga AI) : menu latéral blanc à gauche, barre supérieure complète
 * (recherche, LIVE/TEST, cloche, profil), tiroir de menu sur mobile.
 */
export function AdminShell({
  groups,
  alerts,
  mode,
  admin,
  signOutAction,
  signOutLabel,
  activePath,
  space = "admin",
  children,
}: {
  /** Adresse considérée comme courante (fixtures uniquement). */
  activePath?: string;
  /** « assistant » : espace réduit du mini-administrateur (voir lib/assistant/). */
  space?: "admin" | "assistant";
  groups: AdminNavGroup[];
  alerts: AdminAlert[];
  mode: PaymentMode;
  admin: { name: string; email: string };
  signOutAction: () => Promise<void>;
  /** Libellé de la sortie du menu du profil (« Se déconnecter » par défaut). */
  signOutLabel?: string;
  children: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="bg-paper-raised min-h-dvh lg:grid lg:grid-cols-[18rem_minmax(0,1fr)]">
      <a
        href="#contenu"
        className="bg-brand text-brand-contrast fixed -top-full left-3 z-[100] rounded-md px-4 py-2 text-sm font-semibold focus:top-3"
      >
        Aller au contenu
      </a>

      <aside className="border-sidebar-line bg-sidebar hidden border-r lg:sticky lg:top-0 lg:block lg:h-dvh lg:overflow-y-auto">
        <div className="p-4">
          <SidebarBody groups={groups} activePath={activePath} space={space} />
        </div>
      </aside>

      <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="bg-ink/40 fixed inset-0 z-40 animate-[rise-in_var(--dur-standard)_var(--ease-standard)_both] lg:hidden" />
          <Dialog.Content
            aria-describedby={undefined}
            className="bg-sidebar fixed inset-y-0 left-0 z-50 w-[19rem] max-w-[88vw] overflow-y-auto p-4 shadow-[var(--shadow-pop)] outline-none lg:hidden"
          >
            <Dialog.Title className="sr-only">
              Menu d&apos;administration
            </Dialog.Title>
            <div className="-mt-1 mb-1 flex justify-end">
              <Dialog.Close
                aria-label="Fermer le menu"
                className="text-ink-soft hover:bg-sidebar-hover flex size-11 items-center justify-center rounded-full"
              >
                <IconCroix size={22} />
              </Dialog.Close>
            </div>
            <SidebarBody
              groups={groups}
              activePath={activePath}
              space={space}
              onNavigate={() => setMenuOpen(false)}
            />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="min-w-0">
        <AdminTopbar
          alerts={alerts}
          mode={mode}
          admin={admin}
          signOutAction={signOutAction}
          signOutLabel={signOutLabel}
          onOpenMenu={() => setMenuOpen(true)}
          space={space}
        />
        <main
          id="contenu"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1400px] px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
