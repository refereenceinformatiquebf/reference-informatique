import Link from "next/link";
import { Panel } from "@/components/admin/ui";
import { buttonVariants } from "@/components/ui/button";
import { formatShortDateTime } from "@/lib/format";
import {
  KIND_LABELS,
  STOCK_KINDS,
  maskValue,
  type StockKind,
} from "@/lib/stock/rules";
import type { StockItemView } from "@/lib/stock/server";
import { cn } from "@/lib/utils";

/**
 * Licences et codes remis à ce client (valeurs masquées) et, pour l'assistant, les boutons qui
 * ouvrent la distribution déjà liée à la fiche. Les adresses viennent de la page.
 */
export function FicheStockPanel({
  items,
  distributeHref,
  now = new Date(),
}: {
  items: StockItemView[];
  /** Adresse de la distribution pour un type (assistant seulement) ; absente chez le propriétaire. */
  distributeHref?: (kind: StockKind) => string;
  now?: Date;
}) {
  return (
    <Panel
      title="Licences et codes"
      subtitle={
        items.length > 0
          ? "Déjà remis à ce client"
          : "Rien n'a encore été remis à ce client"
      }
    >
      {items.length > 0 ? (
        <ul className="divide-line mb-4 divide-y">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2 text-sm first:pt-0 last:pb-0"
            >
              <span className="text-ink font-medium">
                {KIND_LABELS[item.kind].label}
              </span>
              <span className="text-ink-soft tabular text-[0.8125rem]">
                <span className="font-mono">
                  {maskValue(item.kind, item.value)}
                </span>
                {item.sentAt
                  ? ` · ${formatShortDateTime(item.sentAt, now)}`
                  : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {distributeHref ? (
        <div className="flex flex-wrap gap-2">
          {STOCK_KINDS.map((kind) => (
            <Link
              key={kind}
              href={distributeHref(kind)}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              Envoyer : {KIND_LABELS[kind].short.toLowerCase()}
            </Link>
          ))}
        </div>
      ) : null}
    </Panel>
  );
}
