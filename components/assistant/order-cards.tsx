import { AdminAction } from "@/components/admin/admin-action";
import { EmptyState, StatusBadge } from "@/components/admin/ui";
import { buttonVariants } from "@/components/ui/button";
import { IconCoche, IconTelephone, IconWhatsapp } from "@/components/icons";
import { chaseSummary } from "@/lib/assistant/rules";
import type { AssistantOrderRow } from "@/lib/assistant/queries";
import {
  markChasedAction,
  remindByEmailAction,
} from "@/lib/actions/assistant/orders";
import { markClientPaidAction } from "@/lib/actions/assistant/payment";
import { formatPrice, formatShortDateTime, timeAgo } from "@/lib/format";
import { ORDER_STATUS_LABELS } from "@/lib/status-labels";
import { cn } from "@/lib/utils";

/**
 * Cartes de commandes de l'espace assistant (mobile d'abord : une carte par commande,
 * jamais de tableau qui défile). Aucune adresse e-mail, aucun jeton : voir
 * lib/assistant/queries.ts.
 *
 * `chaseActions` : « J'ai relancé », la relance par e-mail et « Le client a payé », réservés à la
 * liste « À relancer » (une commande de moins d'une heure n'est pas encore à relancer).
 * `assistantId` : « Le client a payé » est masqué sur les commandes que l'assistant a créées
 * lui-même (le propriétaire valide celles-là). L'identifiant ne quitte jamais le serveur.
 */
export function OrderCards({
  rows,
  chaseActions,
  assistantId,
  empty,
  now = new Date(),
}: {
  rows: AssistantOrderRow[];
  chaseActions: boolean;
  assistantId?: string;
  empty: { title: string; description: string };
  now?: Date;
}) {
  if (rows.length === 0) {
    return (
      <div className="border-line bg-paper rounded-2xl border">
        <EmptyState
          icon={<IconCoche />}
          title={empty.title}
          description={empty.description}
        />
      </div>
    );
  }
  return (
    <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {rows.map((row) => {
        const status = ORDER_STATUS_LABELS[row.status];
        const unpaid = row.status === "EN_ATTENTE" || row.status === "ECHOUE";
        const note = chaseSummary(row.lastChase, (date) => timeAgo(date, now));
        return (
          <li
            key={row.id}
            className="border-line bg-paper shadow-card flex min-w-0 flex-col gap-3 rounded-2xl border p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
              <div className="min-w-0">
                <p className="text-ink text-[1.0625rem] leading-tight font-semibold break-words">
                  {row.clientName}
                </p>
                <p className="text-ink-faint mt-0.5 text-xs">
                  Commande {row.ref} · {formatShortDateTime(row.createdAt, now)}{" "}
                  ({timeAgo(row.createdAt, now)})
                </p>
              </div>
              <StatusBadge label={status.label} variant={status.variant} />
            </div>

            <p className="text-ink text-sm leading-snug">
              {row.quantity > 1 ? `${row.quantity} × ` : ""}
              {row.productName}
              <span className="tabular text-ink-soft">
                {" "}
                · {formatPrice(row.amount)}
              </span>
            </p>

            {row.phone ? (
              <a
                href={`tel:${row.phone.replace(/[^\d+]/g, "")}`}
                className="text-brand-text inline-flex min-h-9 w-fit items-center gap-2 text-sm font-medium"
              >
                <IconTelephone size={16} />
                <span className="tabular">{row.phone}</span>
              </a>
            ) : (
              <p className="text-ink-faint text-sm">
                Pas de numéro de téléphone.
              </p>
            )}

            {note ? (
              <p className="bg-brand-50 text-ink-soft rounded-md px-3 py-2 text-xs">
                {note}
              </p>
            ) : null}

            {unpaid ? (
              <div className="mt-auto flex flex-wrap items-start gap-2 pt-1">
                {row.whatsappUrl ? (
                  <a
                    href={row.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      buttonVariants({ variant: "whatsapp", size: "sm" }),
                    )}
                  >
                    <IconWhatsapp size={16} />
                    Relancer sur WhatsApp
                  </a>
                ) : null}
                {chaseActions ? (
                  <>
                    <AdminAction
                      action={markChasedAction}
                      hidden={{ orderId: row.id }}
                      label="J'ai relancé"
                      variant="outline"
                    />
                    {row.canEmailReminder ? (
                      <AdminAction
                        action={remindByEmailAction}
                        hidden={{ orderId: row.id }}
                        label="Relancer par e-mail"
                        variant="ghost"
                      />
                    ) : null}
                    {row.createdById !== assistantId ? (
                      <AdminAction
                        action={markClientPaidAction}
                        hidden={{ orderId: row.id }}
                        label="Le client a payé"
                        variant="outline"
                        confirm={{
                          title: "Le client a vraiment payé ?",
                          description:
                            "Sa commande passe à « payée » et il reçoit son accès par e-mail tout de suite. Le propriétaire est prévenu et voit que c'est vous qui l'avez noté.",
                          confirmLabel: "Oui, il a payé",
                          reasonLabel:
                            "Comment a-t-il payé ? (Wave, Orange Money, espèces… avec la référence)",
                          reasonRequired: true,
                        }}
                      />
                    ) : null}
                  </>
                ) : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
