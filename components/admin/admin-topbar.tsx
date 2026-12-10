"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { AdminIcon } from "@/components/admin/nav-icons";
import {
  menuContentClass,
  menuItemClass,
} from "@/components/admin/admin-sidebar";
import {
  IconChevronBas,
  IconCloche,
  IconCoche,
  IconCroix,
  IconDeconnexion,
  IconGlobe,
  IconMenu,
  IconRecherche,
  IconUtilisateur,
} from "@/components/icons";
import {
  initialsOf,
  totalAlerts,
  type AdminAlert,
  type PaymentMode,
} from "@/lib/admin/nav";
import { cn } from "@/lib/utils";

const MODE_STYLE: Record<
  PaymentMode,
  { label: string; sentence: string; chip: string; dot: string }
> = {
  live: {
    label: "LIVE",
    sentence: "Paiements en ligne : mode réel. Voir l'état du système.",
    chip: "bg-success-bg text-success-text",
    dot: "bg-success",
  },
  test: {
    label: "TEST",
    sentence:
      "Paiements en ligne : mode test, aucun paiement n'est réel. Voir l'état du système.",
    chip: "bg-warning-bg text-warning-text",
    dot: "bg-warning",
  },
  inconnu: {
    label: "CLÉ ?",
    sentence: "La clé de paiement n'est pas reconnue. Voir l'état du système.",
    chip: "bg-warning-bg text-warning-text",
    dot: "bg-warning",
  },
  absent: {
    label: "PAIEMENT OFF",
    sentence:
      "Aucune clé de paiement : le paiement en ligne est impossible. Voir l'état du système.",
    chip: "bg-danger-bg text-danger-text",
    dot: "bg-danger",
  },
};

/** Pastille LIVE / TEST : lit le type de clé SasPay côté serveur, jamais la clé. */
function ModePill({ mode }: { mode: PaymentMode }) {
  const style = MODE_STYLE[mode];
  return (
    <Link
      href="/admin/etat"
      title={style.sentence}
      className={cn(
        "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[0.6875rem] font-semibold tracking-wide whitespace-nowrap sm:px-3",
        style.chip,
      )}
    >
      <span aria-hidden className={cn("size-2 rounded-full", style.dot)} />
      {style.label}
      <span className="sr-only"> — {style.sentence}</span>
    </Link>
  );
}

function Bell({ alerts }: { alerts: AdminAlert[] }) {
  const total = totalAlerts(alerts);
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={
            total > 0
              ? `À traiter : ${total} en attente`
              : "À traiter : rien en attente"
          }
          className="text-ink-soft hover:bg-paper-raised data-[state=open]:bg-paper-raised relative flex size-11 shrink-0 items-center justify-center rounded-full transition-colors"
        >
          <IconCloche size={22} />
          {total > 0 ? (
            <span
              aria-hidden
              className="bg-warning text-brand-900 tabular absolute top-1 right-0.5 min-w-[1.125rem] rounded-full px-1 py-0.5 text-center text-[0.625rem] leading-none font-bold"
            >
              {total > 99 ? "99+" : total}
            </span>
          ) : null}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className={cn(menuContentClass, "w-[min(22rem,calc(100vw-1.5rem))]")}
        >
          <DropdownMenu.Label className="flex items-center justify-between px-3 pt-2 pb-2">
            <span className="text-ink text-sm font-semibold">À traiter</span>
            <span className="text-ink-faint text-xs">
              {total > 0 ? `${total} en attente` : "Rien en attente"}
            </span>
          </DropdownMenu.Label>
          {alerts.length === 0 ? (
            <div className="flex flex-col items-center px-4 py-6 text-center">
              <span className="bg-success-bg text-success-text flex size-11 items-center justify-center rounded-full">
                <IconCoche size={22} />
              </span>
              <p className="text-ink mt-2 text-sm font-semibold">
                Tout est à jour
              </p>
              <p className="text-ink-soft mt-0.5 text-xs">
                Aucune livraison, commande, devis ou message en attente.
              </p>
            </div>
          ) : (
            alerts.map((alert) => (
              <DropdownMenu.Item
                key={alert.key}
                className={cn(menuItemClass, "min-h-14 py-2")}
                asChild
              >
                <Link href={alert.href}>
                  <span className="bg-brand-50 text-brand-text flex size-9 shrink-0 items-center justify-center rounded-full">
                    <AdminIcon name={alert.icon} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">
                      {alert.label}
                    </span>
                    <span className="text-ink-faint block truncate text-xs">
                      {alert.detail}
                    </span>
                  </span>
                  <span className="bg-warning-bg text-warning-text tabular rounded-full px-2 py-1 text-xs leading-none font-semibold">
                    {alert.count}
                  </span>
                </Link>
              </DropdownMenu.Item>
            ))
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function ProfileMenu({
  name,
  email,
  signOutAction,
  signOutLabel,
  space,
}: {
  name: string;
  email: string;
  signOutAction: () => Promise<void>;
  signOutLabel: string;
  space: "admin" | "assistant";
}) {
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <>
      <form ref={formRef} action={signOutAction} className="hidden" />
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            aria-label={`Mon profil : ${name}`}
            className="hover:bg-paper-raised data-[state=open]:bg-paper-raised flex min-h-11 shrink-0 items-center gap-2 rounded-full p-1 transition-colors sm:pr-3"
          >
            <span
              className="bg-brand-50 text-brand-text flex size-9 items-center justify-center rounded-full text-xs font-semibold"
              aria-hidden
            >
              {initialsOf(name)}
            </span>
            <span className="text-ink hidden max-w-40 truncate text-sm font-medium sm:block">
              {name}
            </span>
            <IconChevronBas
              size={16}
              className="text-ink-faint hidden sm:block"
            />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={8}
            collisionPadding={12}
            className={cn(
              menuContentClass,
              "w-[min(18rem,calc(100vw-1.5rem))]",
            )}
          >
            <DropdownMenu.Label className="border-line mb-1 border-b px-3 pt-2 pb-3">
              <span className="text-ink block truncate text-sm font-semibold">
                {name}
              </span>
              {email && email !== name ? (
                <span className="text-ink-faint block truncate text-xs">
                  {email}
                </span>
              ) : null}
              <span className="text-brand-text mt-1 block text-xs font-medium">
                {space === "assistant" ? "Assistant" : "Administrateur"}
              </span>
            </DropdownMenu.Label>
            <DropdownMenu.Item className={menuItemClass} asChild>
              <Link href="/">
                <IconGlobe size={20} className="text-ink-soft" />
                Voir le site
              </Link>
            </DropdownMenu.Item>
            {space === "admin" ? (
              <DropdownMenu.Item className={menuItemClass} asChild>
                <Link href="/espace-client">
                  <IconUtilisateur size={20} className="text-ink-soft" />
                  Mon espace client
                </Link>
              </DropdownMenu.Item>
            ) : null}
            <DropdownMenu.Separator className="bg-line my-1 h-px" />
            <DropdownMenu.Item
              className={cn(menuItemClass, "text-danger-text font-medium")}
              onSelect={() => formRef.current?.requestSubmit()}
            >
              <IconDeconnexion size={20} />
              {signOutLabel}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </>
  );
}

const searchFieldClass =
  "border-line-strong bg-paper-raised text-ink placeholder:text-ink-faint focus:border-brand min-h-11 w-full rounded-full border pr-4 pl-11 text-sm focus:bg-paper focus:outline-none focus:shadow-[var(--focus-halo)]";

function SearchForm({
  id,
  autoFocus,
  onEscape,
}: {
  id: string;
  autoFocus?: boolean;
  onEscape?: () => void;
}) {
  return (
    <form
      role="search"
      method="get"
      action="/admin/commandes"
      className="relative w-full"
    >
      <label className="sr-only" htmlFor={id}>
        Rechercher une commande ou un client
      </label>
      <IconRecherche
        size={20}
        className="text-ink-faint pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
      />
      <input
        id={id}
        name="q"
        type="search"
        autoComplete="off"
        autoFocus={autoFocus}
        maxLength={100}
        placeholder="Commande, client, téléphone…"
        onKeyDown={(event) => {
          if (event.key === "Escape") onEscape?.();
        }}
        className={searchFieldClass}
      />
    </form>
  );
}

/**
 * Barre supérieure : menu (mobile), recherche globale, pastille LIVE/TEST,
 * cloche « À traiter » et menu du profil.
 */
export function AdminTopbar({
  alerts,
  mode,
  admin,
  signOutAction,
  signOutLabel = "Se déconnecter",
  onOpenMenu,
  space = "admin",
}: {
  alerts: AdminAlert[];
  mode: PaymentMode;
  admin: { name: string; email: string };
  signOutAction: () => Promise<void>;
  /** « Quitter l'aperçu » quand le propriétaire regarde l'espace d'un assistant. */
  signOutLabel?: string;
  onOpenMenu: () => void;
  /** « assistant » : ni recherche globale (elle ouvre /admin), ni pastille LIVE/TEST. */
  space?: "admin" | "assistant";
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const isAdmin = space === "admin";
  return (
    <header className="border-line bg-paper/95 sticky top-0 z-30 border-b backdrop-blur">
      <div className="flex min-h-16 items-center gap-1 px-3 sm:gap-2 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Ouvrir le menu d'administration"
          className="text-ink hover:bg-paper-raised flex size-11 shrink-0 items-center justify-center rounded-full lg:hidden"
        >
          <IconMenu size={22} />
        </button>

        {isAdmin ? (
          <div className="hidden max-w-xl flex-1 md:block">
            <SearchForm id="admin-search" />
          </div>
        ) : null}

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {isAdmin ? (
            <button
              type="button"
              onClick={() => setSearchOpen((value) => !value)}
              aria-expanded={searchOpen}
              aria-controls="admin-search-mobile"
              aria-label={searchOpen ? "Fermer la recherche" : "Rechercher"}
              className="text-ink-soft hover:bg-paper-raised flex size-11 shrink-0 items-center justify-center rounded-full md:hidden"
            >
              {searchOpen ? (
                <IconCroix size={22} />
              ) : (
                <IconRecherche size={22} />
              )}
            </button>
          ) : null}
          {isAdmin ? <ModePill mode={mode} /> : null}
          <Bell alerts={alerts} />
          <ProfileMenu
            name={admin.name}
            email={admin.email}
            signOutAction={signOutAction}
            signOutLabel={signOutLabel}
            space={space}
          />
        </div>
      </div>
      {isAdmin && searchOpen ? (
        <div id="admin-search-mobile" className="px-3 pb-3 md:hidden">
          <SearchForm
            id="admin-search-m"
            autoFocus
            onEscape={() => setSearchOpen(false)}
          />
        </div>
      ) : null}
    </header>
  );
}
