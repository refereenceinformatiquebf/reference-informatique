import Link from "next/link";
import { StatusBadge } from "@/components/admin/ui";
import { buttonVariants } from "@/components/ui/button";
import { IconTelephone, IconWhatsapp } from "@/components/icons";
import { formatDate, formatPrice, timeAgo } from "@/lib/format";
import { whatsappLinkTo } from "@/lib/site";
import {
  clientRef,
  contactMessage,
  emailStatus,
  fullName,
  type ClientView,
} from "@/lib/whatsapp-clients/rules";
import { cn } from "@/lib/utils";

/** Pastilles d'état d'une fiche : archivée, e-mail, reçu. Partagées par la carte et la fiche. */
export function ClientBadges({
  client,
  emailsEnabled,
}: {
  client: ClientView;
  emailsEnabled: boolean;
}) {
  const mail = emailStatus(client);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {client.archivedAt ? (
        <StatusBadge label="Archivée" variant="neutral" />
      ) : null}
      {mail === "sent" ? (
        <StatusBadge label="E-mail envoyé" variant="success" />
      ) : null}
      {mail === "pending" && emailsEnabled && !client.archivedAt ? (
        <StatusBadge label="E-mail non envoyé" variant="warning" />
      ) : null}
      {client.receiptNumber ? (
        <StatusBadge label={`Reçu ${client.receiptNumber}`} variant="success" />
      ) : null}
    </div>
  );
}

/**
 * Carte d'une fiche (mobile d'abord : une carte par client, jamais de tableau qui défile). Les
 * adresses viennent de la page (`detailHref`) : ce composant n'écrit aucun chemin lui-même.
 */
export function ClientCard({
  client,
  detailHref,
  emailsEnabled,
  showAuthor,
  now = new Date(),
}: {
  client: ClientView;
  detailHref: string;
  emailsEnabled: boolean;
  /** Administration : montre qui a enregistré la fiche. */
  showAuthor?: boolean;
  now?: Date;
}) {
  const chat = whatsappLinkTo(client.phone, contactMessage(client));
  return (
    <li
      className={cn(
        "border-line bg-paper shadow-card flex min-w-0 flex-col gap-3 rounded-2xl border p-4 sm:p-5",
        client.archivedAt && "opacity-75",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <Link
            href={detailHref}
            className="text-ink hover:text-brand-text text-[1.0625rem] leading-tight font-semibold break-words"
          >
            {fullName(client)}
          </Link>
          <p className="text-ink-faint mt-0.5 text-xs">
            Fiche {clientRef(client.id)} · {formatDate(client.servedOn)} (
            {timeAgo(client.createdAt, now)})
            {showAuthor && client.createdByLabel
              ? ` · par ${client.createdByLabel}`
              : ""}
          </p>
        </div>
        <ClientBadges client={client} emailsEnabled={emailsEnabled} />
      </div>

      <p className="text-ink text-sm leading-snug break-words">
        {client.serviceName}
        {client.amountPaid ? (
          <span className="tabular text-ink-soft">
            {" "}
            · {formatPrice(client.amountPaid)}
          </span>
        ) : null}
      </p>

      <a
        href={`tel:${client.phone.replace(/[^\d+]/g, "")}`}
        className="text-brand-text inline-flex min-h-9 w-fit items-center gap-2 text-sm font-medium"
      >
        <IconTelephone size={16} />
        <span className="tabular">{client.phone}</span>
      </a>

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        <a
          href={chat}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: "whatsapp", size: "sm" }))}
        >
          <IconWhatsapp size={16} />
          Contacter sur WhatsApp
        </a>
        <Link
          href={detailHref}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          Ouvrir la fiche
        </Link>
      </div>
    </li>
  );
}
