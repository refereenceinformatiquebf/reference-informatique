import type { ReactNode } from "react";
import { Facts, Panel } from "@/components/admin/ui";
import { ClientBadges } from "./client-card";
import { formatDate, formatDateTime, formatPrice, timeAgo } from "@/lib/format";
import {
  clientRef,
  eventLabel,
  fullName,
  type ClientView,
} from "@/lib/whatsapp-clients/rules";
import type { ClientEventView } from "@/lib/whatsapp-clients/server";

/**
 * Fiche détaillée d'un client WhatsApp : toutes les informations, la zone d'actions (passée par la
 * page, car l'assistant et l'administrateur n'ont pas les mêmes actions) et l'historique complet.
 */
export function ClientDetail({
  client,
  events,
  emailsEnabled,
  showAuthor,
  children,
  now = new Date(),
}: {
  client: ClientView;
  events: ClientEventView[];
  emailsEnabled: boolean;
  showAuthor?: boolean;
  /** Zone d'actions (contacter, e-mail, reçu, archiver…). */
  children?: ReactNode;
  now?: Date;
}) {
  const email = client.email;
  const items = [
    { label: "Nom", value: fullName(client) },
    {
      label: "Téléphone",
      value: <span className="tabular">{client.phone}</span>,
    },
    {
      label: "E-mail",
      value: email ?? <span className="text-ink-faint">Aucune adresse</span>,
    },
    { label: "Service payé", value: client.serviceName },
    {
      label: "Montant payé",
      value: client.amountPaid ? (
        <span className="tabular">{formatPrice(client.amountPaid)}</span>
      ) : (
        <span className="text-ink-faint">Non renseigné</span>
      ),
    },
    { label: "Date du paiement", value: formatDate(client.servedOn) },
    {
      label: "Enregistrée",
      value: `${formatDateTime(client.createdAt)} (${timeAgo(client.createdAt, now)})`,
    },
    ...(showAuthor
      ? [
          {
            label: "Enregistrée par",
            value: client.createdByLabel ?? "Inconnu",
          },
        ]
      : []),
    {
      label: "E-mail de confirmation",
      value: client.emailSentAt
        ? `Envoyé ${client.emailSendCount > 1 ? `${client.emailSendCount} fois, ` : ""}le ${formatDateTime(client.emailSentAt)}`
        : email
          ? "Pas encore envoyé"
          : "Sans objet (pas d'e-mail)",
    },
    {
      label: "Reçu",
      value: client.receiptNumber
        ? `${client.receiptNumber}${client.receiptEmailCount > 0 ? ` · envoyé par e-mail ${client.receiptEmailCount} fois` : ""}`
        : "Pas encore établi",
    },
    ...(client.archivedAt
      ? [
          {
            label: "Archivée",
            value: `Le ${formatDate(client.archivedAt)}${client.archiveReason ? ` — ${client.archiveReason}` : ""}`,
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <Panel
        title={`Fiche ${clientRef(client.id)}`}
        actions={<ClientBadges client={client} emailsEnabled={emailsEnabled} />}
      >
        <Facts items={items} />
        {client.notes ? (
          <div className="border-line mt-4 border-t pt-4">
            <p className="text-ink-faint text-xs tracking-wide uppercase">
              Note
            </p>
            <p className="text-ink mt-0.5 text-sm break-words whitespace-pre-line">
              {client.notes}
            </p>
          </div>
        ) : null}
      </Panel>

      {children}

      <Panel
        title="Historique"
        subtitle="Tout ce qui s'est passé sur cette fiche."
      >
        {events.length === 0 ? (
          <p className="text-ink-soft text-sm">Aucun événement.</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {events.map((event) => (
              <li
                key={event.id}
                className="border-line flex min-w-0 flex-col gap-0.5 border-l-2 pl-3"
              >
                <p className="text-ink text-sm font-medium">
                  {eventLabel(event.type)}
                </p>
                {event.detail ? (
                  <p className="text-ink-soft text-[0.8125rem] break-words">
                    {event.detail}
                  </p>
                ) : null}
                <p className="text-ink-faint text-xs">
                  {formatDateTime(event.createdAt)}
                  {event.actorLabel ? ` · ${event.actorLabel}` : ""}
                </p>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  );
}
