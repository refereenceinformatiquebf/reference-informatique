import Link from "next/link";
import { AdminAction } from "@/components/admin/admin-action";
import { EmptyState, StatusBadge } from "@/components/admin/ui";
import { IconCommande, IconWhatsapp } from "@/components/icons";
import { validateOrderManuallyAction } from "@/lib/actions/admin/orders";
import { formatPrice, formatShortDateTime } from "@/lib/format";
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
  paidAt: Date | null;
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

const head =
  "px-2.5 py-3 text-left text-xs font-semibold tracking-wide whitespace-nowrap uppercase sm:px-3";
const cell = "px-2.5 py-2.5 align-middle whitespace-nowrap sm:px-3";

/**
 * Liste des commandes : UNE ligne par commande, sur téléphone comme sur
 * ordinateur. Comme dans l'administration d'Expert du Numérique, le tableau se
 * fait glisser de côté pour voir le statut, la date de commande et de paiement ;
 * le nom du client reste figé à gauche pour savoir de quelle commande on lit la
 * suite. Les commandes non payées se relancent sur WhatsApp ou se valident
 * directement depuis la ligne.
 */
export function OrderLines({
  rows,
  empty = "Aucune commande.",
  compact = false,
}: {
  rows: OrderLine[];
  empty?: string;
  /** Sans les colonnes Paiement, Canal et Livraison (tableau de bord). */
  compact?: boolean;
}) {
  if (rows.length === 0) {
    return (
      <div className="border-line bg-paper rounded-2xl border">
        <EmptyState icon={<IconCommande />} title={empty} />
      </div>
    );
  }
  return (
    <div className="border-line bg-paper shadow-card overflow-hidden rounded-2xl border">
      <div className="relative overflow-x-auto overscroll-x-contain">
        <table className="w-full text-sm">
          <thead className="bg-paper-raised text-ink-faint">
            <tr>
              <th
                scope="col"
                className={cn(
                  head,
                  "bg-paper-raised border-line sticky left-0 z-10 border-r",
                )}
              >
                Client
              </th>
              <th scope="col" className={head}>
                Statut
              </th>
              <th scope="col" className={cn(head, "text-right")}>
                Montant
              </th>
              <th scope="col" className={head}>
                Produit
              </th>
              <th scope="col" className={head}>
                Date
              </th>
              {compact ? null : (
                <>
                  <th scope="col" className={head}>
                    Paiement
                  </th>
                  <th scope="col" className={head}>
                    Livraison
                  </th>
                </>
              )}
              <th scope="col" className={head}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-line divide-y">
            {rows.map((row) => {
              const status = ORDER_STATUS_LABELS[row.status];
              const product = `${row.quantity > 1 ? `${row.quantity} × ` : ""}${row.productName}`;
              const delivery =
                row.deliveryStatus && row.status === "PAYE"
                  ? DELIVERY_LABELS[row.deliveryStatus]
                  : null;
              const canValidate =
                row.status === "EN_ATTENTE" || row.status === "ECHOUE";
              return (
                <tr key={row.id} className="group">
                  <td
                    className={cn(
                      cell,
                      "bg-paper group-hover:bg-paper-raised border-line sticky left-0 z-10 max-w-[6.75rem] border-r sm:max-w-[11rem]",
                    )}
                  >
                    <Link
                      href={`/admin/commandes/${row.id}`}
                      title={row.clientName}
                      className="text-brand-text block truncate font-semibold underline-offset-4 hover:underline"
                    >
                      {row.clientName}
                    </Link>
                  </td>
                  <td className={cell}>
                    <StatusBadge
                      label={status.label}
                      variant={status.variant}
                    />
                  </td>
                  <td
                    className={cn(
                      cell,
                      "text-ink tabular text-right font-semibold",
                    )}
                  >
                    {formatPrice(row.amount)}
                  </td>
                  <td
                    title={product}
                    className={cn(cell, "text-ink max-w-[12rem] truncate")}
                  >
                    {product}
                    {row.manual ? (
                      <span className="text-ink-faint text-xs"> · équipe</span>
                    ) : row.channel === "WHATSAPP" ? (
                      <span className="text-ink-faint text-xs">
                        {" "}
                        · WhatsApp
                      </span>
                    ) : null}
                  </td>
                  <td className={cn(cell, "text-ink-soft text-xs")}>
                    {formatShortDateTime(row.createdAt)}
                  </td>
                  {compact ? null : (
                    <>
                      <td className={cn(cell, "text-ink-soft text-xs")}>
                        {row.paidAt ? formatShortDateTime(row.paidAt) : "—"}
                      </td>
                      <td className={cell}>
                        {delivery ? (
                          <StatusBadge
                            label={delivery.label}
                            variant={delivery.variant}
                          />
                        ) : (
                          <span className="text-ink-faint">—</span>
                        )}
                      </td>
                    </>
                  )}
                  <td className={cell}>
                    <div className="flex items-center justify-end gap-2">
                      {row.whatsappUrl ? (
                        <a
                          href={row.whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Relancer ${row.clientName} sur WhatsApp`}
                          title="Relancer sur WhatsApp"
                          className="bg-success-bg text-success-text flex size-9 shrink-0 items-center justify-center rounded-full hover:brightness-95 focus-visible:shadow-[var(--focus-halo)] focus-visible:outline-none"
                        >
                          <IconWhatsapp size={18} />
                        </a>
                      ) : null}
                      {canValidate ? (
                        <AdminAction
                          action={validateOrderManuallyAction}
                          hidden={{ orderId: row.id }}
                          label="Valider"
                          variant="primary"
                          confirm={{
                            title: `Valider le paiement de ${row.clientName} ?`,
                            description:
                              "À utiliser quand l'argent est bien arrivé (Mobile Money direct, espèces, WhatsApp). Le client reçoit son accès et un email de confirmation.",
                            confirmLabel: "Valider le paiement",
                          }}
                        />
                      ) : null}
                      <Link
                        href={`/admin/commandes/${row.id}`}
                        className="text-ink-faint hover:text-brand-text text-xs"
                      >
                        Détail →
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
