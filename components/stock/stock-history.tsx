import { CopyButton } from "@/components/stock/copy-button";
import { EmptyState, StatusBadge } from "@/components/admin/ui";
import { IconCle, IconWhatsapp } from "@/components/icons";
import { formatShortDateTime } from "@/lib/format";
import { whatsappLinkTo } from "@/lib/site";
import { KIND_LABELS, clientMessage, maskValue } from "@/lib/stock/rules";
import type { StockItemView } from "@/lib/stock/server";

/**
 * Les licences et codes envoyés, du plus récent au plus ancien. La valeur est masquée dans la liste ;
 * « Voir le message » montre le message complet (pour le renvoyer ou le copier). Un assistant ne
 * reçoit que SES envois (lecture filtrée dans lib/stock/server.ts).
 */
export function StockHistory({
  items,
  now = new Date(),
}: {
  items: StockItemView[];
  now?: Date;
}) {
  if (items.length === 0) {
    return (
      <EmptyState
        compact
        icon={<IconCle />}
        title="Aucun envoi pour l'instant"
        description="Les licences et les codes que vous distribuez apparaissent ici."
      />
    );
  }
  return (
    <ul className="divide-line divide-y">
      {items.map((item) => {
        const firstName = item.clientName?.split(" ")[0] ?? null;
        const text = clientMessage(item.kind, item.value, { firstName });
        const link = item.clientPhone
          ? whatsappLinkTo(item.clientPhone, text)
          : null;
        return (
          <li key={item.id} className="py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
              <div className="min-w-0">
                <p className="text-ink text-sm font-semibold break-words">
                  {item.clientName ?? "Client non précisé"}
                </p>
                <p className="text-ink-faint text-xs">
                  {item.sentAt ? formatShortDateTime(item.sentAt, now) : "—"}
                  {item.clientPhone ? ` · ${item.clientPhone}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge
                  label={KIND_LABELS[item.kind].short}
                  variant="neutral"
                />
                <span className="text-ink-soft tabular font-mono text-xs">
                  {maskValue(item.kind, item.value)}
                </span>
              </div>
            </div>
            <details className="mt-2">
              <summary className="text-brand-text cursor-pointer text-sm font-medium">
                Voir le message
              </summary>
              <pre className="bg-paper-raised border-line text-ink mt-2 rounded-lg border p-3 font-sans text-sm whitespace-pre-wrap">
                {text}
              </pre>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {link ? (
                  <a
                    href={link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-9 items-center gap-2 rounded-md bg-green-600 px-3.5 py-1.5 text-[0.8125rem] font-medium text-white hover:brightness-110"
                  >
                    <IconWhatsapp size={16} />
                    Renvoyer sur WhatsApp
                  </a>
                ) : null}
                <CopyButton text={text} label="Copier le message" />
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
