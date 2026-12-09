"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { AdminIcon } from "@/components/admin/nav-icons";
import {
  IconChevronBas,
  IconCoche,
  IconGlobe,
  IconUtilisateur,
} from "@/components/icons";
import { isActiveNavItem, type AdminNavGroup } from "@/lib/admin/nav";
import { cn } from "@/lib/utils";

export const menuContentClass =
  "bg-paper border-line shadow-pop z-50 min-w-56 rounded-xl border p-1.5 animate-[rise-in_var(--dur-standard)_var(--ease-standard)_both]";

export const menuItemClass =
  "text-ink flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-brand-50 data-[highlighted]:text-brand-text";

/**
 * Sélecteur d'espace façon SasPay : on y voit l'espace courant (l'administration)
 * et on passe d'un clic au site public ou à son espace client.
 */
function WorkspaceSwitcher({ space }: { space: "admin" | "assistant" }) {
  const isAdmin = space === "admin";
  const label = isAdmin ? "Administration" : "Assistant";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="border-sidebar-line hover:bg-sidebar-hover data-[state=open]:bg-sidebar-hover flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 text-left transition-colors"
        >
          <span
            className="bg-brand text-brand-contrast flex size-9 shrink-0 items-center justify-center rounded-lg text-sm font-semibold"
            aria-hidden
          >
            RI
          </span>
          <span className="min-w-0 flex-1">
            <span className="text-ink block truncate text-[0.8125rem] leading-tight font-semibold tracking-tight">
              Référence Informatique
            </span>
            <span className="text-ink-faint block truncate text-xs">
              {label}
            </span>
          </span>
          <IconChevronBas size={18} className="text-ink-faint shrink-0" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          className={cn(
            menuContentClass,
            "w-[var(--radix-dropdown-menu-trigger-width)]",
          )}
        >
          <DropdownMenu.Label className="text-ink-faint px-3 pt-1.5 pb-1 text-[0.6875rem] font-semibold tracking-wider uppercase">
            Espaces
          </DropdownMenu.Label>
          <DropdownMenu.Item
            className={cn(menuItemClass, "font-semibold")}
            asChild
          >
            <Link href={isAdmin ? "/admin" : "/assistant"}>
              <span className="bg-brand text-brand-contrast flex size-7 items-center justify-center rounded-md text-[0.6875rem] font-semibold">
                RI
              </span>
              <span className="flex-1">{label}</span>
              <IconCoche size={18} className="text-brand-text" />
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItemClass} asChild>
            <Link href="/">
              <IconGlobe size={20} className="text-ink-soft" />
              Voir le site
            </Link>
          </DropdownMenu.Item>
          {isAdmin ? (
            <DropdownMenu.Item className={menuItemClass} asChild>
              <Link href="/espace-client">
                <IconUtilisateur size={20} className="text-ink-soft" />
                Mon espace client
              </Link>
            </DropdownMenu.Item>
          ) : null}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function NavList({
  groups,
  onNavigate,
  activePath,
}: {
  groups: AdminNavGroup[];
  onNavigate?: () => void;
  activePath?: string;
}) {
  const currentPath = usePathname();
  const pathname = activePath ?? currentPath;
  return (
    <nav aria-label="Administration" className="space-y-6">
      {groups.map((group) => (
        <div key={group.title}>
          <p className="text-sidebar-title mb-1.5 px-3 text-[0.6875rem] font-semibold tracking-wider uppercase">
            {group.title}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = isActiveNavItem(pathname, item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-[var(--dur-standard)]",
                      active
                        ? "bg-sidebar-active text-sidebar-active-fg shadow-action"
                        : "text-ink-soft hover:bg-sidebar-hover hover:text-ink",
                    )}
                  >
                    <AdminIcon
                      name={item.icon}
                      className={cn("shrink-0", !active && "text-ink-faint")}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {item.label}
                    </span>
                    {item.badge ? (
                      <span
                        className={cn(
                          "tabular rounded-full px-2 py-0.5 text-[0.6875rem] leading-none font-semibold",
                          active
                            ? "bg-white/25 text-white"
                            : "bg-brand-50 text-brand-text",
                        )}
                        aria-label={`${item.badge} à traiter`}
                      >
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Contenu du menu latéral : sélecteur d'espace + navigation. Sert au bureau et au tiroir mobile. */
export function SidebarBody({
  groups,
  onNavigate,
  activePath,
  space = "admin",
}: {
  groups: AdminNavGroup[];
  onNavigate?: () => void;
  activePath?: string;
  space?: "admin" | "assistant";
}) {
  return (
    <div className="flex flex-col gap-6">
      <WorkspaceSwitcher space={space} />
      <NavList
        groups={groups}
        onNavigate={onNavigate}
        activePath={activePath}
      />
    </div>
  );
}
