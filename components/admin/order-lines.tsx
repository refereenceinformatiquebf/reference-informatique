import Link from "next/link";
import { IconWhatsapp } from "@/components/icons";
import { StatusBadge } from "@/components/admin/ui";
import { formatDateTime, formatPrice } from "@/lib/format";
import { ORDER_STATUS_LABELS } from "@/lib/status-labels";
import { cn } from "@/lib/utils";

export type OrderLine = {
  id: string;
  clientName: string;
  productName: string;
  quantity: number;
  amount: number;
  status: keyof typeof ORDER_STATUS_LABELS;
  channel: "BOUTIQUE" | "WHATSAPP";
  createdAt: Date;
  manual: boolean;
  deliveryStatus: "A_PREPARER" | "EN_LIVRAISON" | "LIVREE" | null;
  /** Relance rapide d'une commande non payée : message complet déjà rédigé. */
  whatsappUrl?: string | null;
};

const DELIVERY_LABELS = {
  A_PREPARER: { label: "À préparer", variant: "warning" },
  EN_LIVRAISON: { label: "En livraison", variant: "neutral" },
  LIVREE: { label: "Livrée", variant: "success" },
} as const;

const DOT: Record<string, string> = {
  warning: "bg-warning-text",
  success: "bg-success-text",
  danger: "bg-danger-text",
  neutral: "bg-ink-faint",
};

const GRID_FULL =
  "md:grid-cols-[8rem_minmax(0,1.2fr)_minmax(0,1.6fr)_7.5rem_5rem_6.5rem_6.5rem_2.5rem]";
const GRID_COMPACT =
  "md:grid-cols-[8rem_minmax(0,1.2fr)_minmax(0,1.6fr)_7.5rem_6.5rem_2.5rem]";

/**
 * Liste des commandes : UNE ligne par commande, y compris sur téléphone (rien
 * ne passe à la ligne : les textes longs sont coupés par « … »). Toute la
 * ligne ouvre la commande ; seul le bouton WhatsApp, quand la commande n'est
 * pas payée, a sa propre action.
 */
export function OrderLines({
  rows,
  empty = "Aucune commande.",
  compact = false,
}: {
  rows: OrderLine[];
  empty?: string;
  /** Sans les colonnes Canal et Livraison (tableau de bord). */
  compact?: boolean;
}) {
  if (rows.length === 0) {
    return (
      <p className="border-line bg-paper text-ink-soft rounded-xl border px-4 py-10 text-center text-sm">
        {empty}
      </p>
    );
  }
  const grid = compact ? GRID_COMPACT : GRID_FULL;
  return (
    <div className="border-line bg-paper shadow-card overflow-hidden rounded-xl border">
      <div
        aria-hidden
        className={cn(
          "bg-paper-raised text-ink-faint hidden items-center gap-3 px-4 py-3 text-xs font-semibold tracking-wide uppercase md:grid",
          grid,
        )}
      >
        <span>Date</span>
        <span>Client</span>
        <span>Produit</span>
        <span className="text-right">Montant</span>
        {compact ? null : <span>Canal</span>}
        <span>Statut</span>
        {compact ? null : <span>Livraison</span>}
        <span />
      </div>
      <ul className="divide-line md:border-line divide-y md:border-t">
        {rows.map((row) => {
          const status = ORDER_STATUS_LABELS[row.status];
          const product = `${row.quantity > 1 ? `${row.quantity} × ` : ""}${row.productName}`;
          const delivery =
            row.deliveryStatus && row.status === "PAYE"
              ? DELIVERY_LABELS[row.deliveryStatus]
              : null;
          const whatsapp = row.whatsappUrl ? (
            <a
              href={row.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Relancer ${row.clientName} sur WhatsApp`}
              title="Relancer sur WhatsApp"
              className="bg-success-bg text-success-text pointer-events-auto relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full hover:brightness-95 focus-visible:shadow-[var(--focus-halo)] focus-visible:outline-none"
            >
              <IconWhatsapp size={18} />
            </a>
          ) : null;

          return (
            <li
              key={row.id}
              className="hover:bg-paper-raised/60 relative transition-colors"
            >
              <Link
                href={`/admin/commandes/${row.id}`}
                aria-label={`Commande de ${row.clientName} — ${product}`}
                className="absolute inset-0 z-0 focus-visible:shadow-[inset_var(--focus-halo)] focus-visible:outline-none"
              />

              {/* Téléphone : point de statut, « client · produit », montant. */}
              <div className="pointer-events-none flex h-12 items-center gap-2.5 px-3 md:hidden">
                <span
                  className={cn(
                    "size-2.5 shrink-0 rounded-full",
                    DOT[status.variant],
                  )}
                >
                  <span className="sr-only">{status.label}</span>
                </span>
                <p className="flex min-w-0 flex-1 items-baseline gap-1.5 text-sm">
                  <span className="text-ink max-w-[48%] shrink truncate font-semibold">
                    {row.clientName}
                  </span>
                  <span className="text-ink-faint min-w-0 flex-1 truncate">
                    {product}
                  </span>
                </p>
                <span className="text-ink tabular shrink-0 text-[0.8125rem] font-semibold">
                  {formatPrice(row.amount)}
                </span>
                {whatsapp}
              </div>

              {/* Ordinateur : colonnes. */}
              <div
                className={cn(
                  "pointer-events-none hidden items-center gap-3 px-4 py-3 text-sm md:grid",
                  grid,
                )}
              >
                <span className="text-ink-soft truncate text-xs">
                  {formatDateTime(row.createdAt)}
                </span>
                <span
                  title={row.clientName}
                  className="text-brand-text truncate font-semibold"
                >
                  {row.clientName}
                </span>
                <span title={product} className="text-ink truncate">
                  {product}
                  {row.manual ? (
                    <span className="text-ink-faint text-xs"> · équipe</span>
                  ) : null}
                </span>
                <span className="text-ink tabular text-right font-semibold">
                  {formatPrice(row.amount)}
                </span>
                {compact ? null : (
                  <span className="text-ink-soft text-xs">
                    {row.channel === "BOUTIQUE" ? "SasPay" : "WhatsApp"}
                  </span>
                )}
                <span>
                  <StatusBadge label={status.label} variant={status.variant} />
                </span>
                {compact ? null : (
                  <span>
                    {delivery ? (
                      <StatusBadge
                        label={delivery.label}
                        variant={delivery.variant}
                      />
                    ) : (
                      <span className="text-ink-faint">—</span>
                    )}
                  </span>
                )}
                <span className="flex justify-end">{whatsapp}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
