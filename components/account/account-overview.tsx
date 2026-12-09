import Link from "next/link";
import { Button } from "@/components/ui/button";
import { IconChip } from "@/components/ui/section";
import type { IconKey } from "@/lib/catalog/types";
import type { AccountSummary, NextAction } from "@/lib/account/summary";
import { cn } from "@/lib/utils";

export type AccountTab = "formations" | "commandes" | "devis";

const ACTION_ICON: Record<NextAction["kind"], IconKey> = {
  "resume-payment": "horloge",
  "open-purchase": "formation",
  discover: "recherche",
};

function Tile({
  icon,
  label,
  value,
  hint,
  alert,
  onSelect,
}: {
  icon: IconKey;
  label: string;
  value: number;
  hint?: string;
  alert?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="border-line bg-paper shadow-card hover:border-brand focus-visible:border-brand flex min-h-24 min-w-0 flex-col items-start gap-2 rounded-xl border p-3 text-left transition-colors focus-visible:shadow-[var(--focus-halo)] focus-visible:outline-none sm:flex-row sm:items-center sm:gap-3 sm:p-4"
    >
      <IconChip name={icon} size={36} />
      <span className="flex min-w-0 flex-col">
        <span className="font-display text-ink tabular text-[1.75rem] leading-none">
          {value}
        </span>
        <span className="text-ink-soft mt-1 text-xs leading-tight sm:text-[0.8125rem]">
          {label}
        </span>
        {hint ? (
          <span
            className={cn(
              "mt-1 text-[0.6875rem] leading-tight font-medium",
              alert ? "text-warning-text" : "text-ink-faint",
            )}
          >
            {hint}
          </span>
        ) : null}
      </span>
    </button>
  );
}

/**
 * Le client voit d'un coup d'œil ce qu'il a, et la seule chose à faire ensuite :
 * trois chiffres cliquables (ils ouvrent l'onglet correspondant) et une carte
 * « prochaine action ».
 */
export function AccountOverview({
  summary,
  action,
  onSelect,
  className,
}: {
  summary: AccountSummary;
  action: NextAction;
  onSelect: (tab: AccountTab) => void;
  className?: string;
}) {
  const urgent = action.kind === "resume-payment";
  return (
    <section aria-label="Aperçu de votre espace" className={className}>
      <div
        className={cn(
          "flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between",
          urgent
            ? "border-warning/30 bg-warning-bg"
            : "border-line bg-brand-50",
        )}
      >
        <div className="flex min-w-0 items-start gap-4">
          <IconChip
            name={
              action.kind === "open-purchase" && action.isLicence
                ? "cadenas"
                : ACTION_ICON[action.kind]
            }
            size={44}
            className="bg-paper"
          />
          <div className="min-w-0">
            <p className="font-display text-ink text-[1.25rem] leading-tight">
              {action.title}
            </p>
            <p className="text-ink-soft mt-1 text-sm leading-relaxed">
              {action.detail}
            </p>
          </div>
        </div>
        <Button asChild size="lg" className="w-full shrink-0 sm:w-auto">
          <Link href={action.href}>{action.label}</Link>
        </Button>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
        <Tile
          icon="formation"
          label={summary.ready > 1 ? "Achats prêts" : "Achat prêt"}
          value={summary.ready}
          onSelect={() => onSelect("formations")}
        />
        <Tile
          icon="panier"
          label={summary.orders > 1 ? "Commandes" : "Commande"}
          value={summary.orders}
          hint={
            summary.pendingPayments > 0
              ? `${summary.pendingPayments} à régler`
              : undefined
          }
          alert
          onSelect={() => onSelect("commandes")}
        />
        <Tile
          icon="devis"
          label="Devis en cours"
          value={summary.openQuotes}
          onSelect={() => onSelect("devis")}
        />
      </div>
    </section>
  );
}
