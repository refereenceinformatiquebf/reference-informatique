import Link from "next/link";
import { AdminAction } from "@/components/admin/admin-action";
import { Panel } from "@/components/admin/ui";
import { buttonVariants } from "@/components/ui/button";
import {
  IconMail,
  IconPdf,
  IconTelephone,
  IconWhatsapp,
} from "@/components/icons";
import type { ActionResult } from "@/lib/admin/action";
import { whatsappLinkTo } from "@/lib/site";
import {
  MAX_EMAIL_SENDS,
  contactMessage,
  type ClientView,
} from "@/lib/whatsapp-clients/rules";
import { cn } from "@/lib/utils";

type ServerAction = (
  state: ActionResult,
  formData: FormData,
) => Promise<ActionResult>;

export type ClientActionSet = {
  contacted: ServerAction;
  sendEmail: ServerAction;
  sendReceipt: ServerAction;
  archive: ServerAction;
  restore: ServerAction;
  /** Administration seulement. */
  remove?: ServerAction;
};

/**
 * Zone d'actions d'une fiche : contacter, e-mail, reçu, archivage (et suppression pour
 * l'administrateur). Les actions serveur et les adresses viennent de la page : chaque rôle a les
 * siennes, et la couche de données revérifie la propriété de la fiche à chaque appel.
 */
export function ClientActions({
  client,
  actions,
  emailsEnabled,
  receiptHref,
  editHref,
  edit = { allowed: true, note: null },
}: {
  client: ClientView;
  actions: ClientActionSet;
  emailsEnabled: boolean;
  /** Adresse du PDF du reçu (ouvre le document). */
  receiptHref: string;
  editHref: string;
  /**
   * Droit de modifier : l'assistant n'a que 24 h après l'enregistrement (voir editStatus). Passé
   * ce délai, « Modifier » et l'archivage disparaissent et la phrase explique pourquoi.
   */
  edit?: { allowed: boolean; note: string | null };
}) {
  const hidden = { clientId: client.id };
  const archived = Boolean(client.archivedAt);
  const chat = whatsappLinkTo(client.phone, contactMessage(client));
  const canEmail = emailsEnabled && Boolean(client.email) && !archived;
  const canReceipt = Boolean(client.amountPaid) && !archived;

  return (
    <div className="flex flex-col gap-6">
      <Panel
        title="Contacter le client"
        subtitle="Ouvre WhatsApp ou l'appel ; notez ensuite que vous l'avez fait."
      >
        <div className="flex flex-wrap items-start gap-2">
          <a
            href={chat}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ variant: "whatsapp", size: "md" }))}
          >
            <IconWhatsapp size={18} />
            Écrire sur WhatsApp
          </a>
          <a
            href={`tel:${client.phone.replace(/[^\d+]/g, "")}`}
            className={cn(buttonVariants({ variant: "outline", size: "md" }))}
          >
            <IconTelephone size={18} />
            Appeler
          </a>
          {client.email ? (
            <a
              href={`mailto:${client.email}`}
              className={cn(buttonVariants({ variant: "outline", size: "md" }))}
            >
              <IconMail size={18} />
              Écrire un e-mail
            </a>
          ) : null}
        </div>
        <div className="mt-3 flex flex-wrap items-start gap-2">
          <AdminAction
            action={actions.contacted}
            hidden={{ ...hidden, channel: "WhatsApp" }}
            label="J'ai écrit sur WhatsApp"
            variant="ghost"
            size="sm"
          />
          <AdminAction
            action={actions.contacted}
            hidden={{ ...hidden, channel: "Appel" }}
            label="J'ai appelé"
            variant="ghost"
            size="sm"
          />
        </div>
      </Panel>

      <Panel
        title="E-mail et reçu"
        subtitle="Les e-mails présentent aussi nos autres services."
      >
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-ink text-sm font-medium">
              E-mail de confirmation
            </p>
            {!client.email ? (
              <p className="text-ink-soft mt-1 text-[0.8125rem]">
                {edit.allowed
                  ? "Ce client n'a pas d'adresse e-mail : ajoutez-la avec « Modifier »."
                  : "Ce client n'a pas d'adresse e-mail : demandez au propriétaire de l'ajouter."}
              </p>
            ) : !emailsEnabled ? (
              <p className="text-ink-soft mt-1 text-[0.8125rem]">
                L&apos;envoi d&apos;e-mails n&apos;est pas encore activé par le
                propriétaire.
              </p>
            ) : archived ? (
              <p className="text-ink-soft mt-1 text-[0.8125rem]">
                Fiche archivée : rétablissez-la pour écrire au client.
              </p>
            ) : client.emailSendCount >= MAX_EMAIL_SENDS ? (
              <p className="text-ink-soft mt-1 text-[0.8125rem]">
                Déjà envoyé {MAX_EMAIL_SENDS} fois : limite atteinte.
              </p>
            ) : (
              <div className="mt-2">
                <AdminAction
                  action={actions.sendEmail}
                  hidden={hidden}
                  label={
                    client.emailSentAt
                      ? "Renvoyer l'e-mail de confirmation"
                      : "Envoyer l'e-mail de confirmation"
                  }
                  variant="outline"
                  size="sm"
                />
              </div>
            )}
          </div>

          <div className="border-line border-t pt-4">
            <p className="text-ink text-sm font-medium">Reçu de paiement</p>
            {!client.amountPaid ? (
              <p className="text-ink-soft mt-1 text-[0.8125rem]">
                {edit.allowed
                  ? "Indiquez le montant payé avec « Modifier » : un reçu en a besoin."
                  : "Le montant payé n'est pas indiqué : demandez au propriétaire de l'ajouter pour faire un reçu."}
              </p>
            ) : archived ? (
              <p className="text-ink-soft mt-1 text-[0.8125rem]">
                Fiche archivée : rétablissez-la pour faire un reçu.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap items-start gap-2">
                <a
                  href={receiptHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                  )}
                >
                  <IconPdf size={16} />
                  {client.receiptNumber
                    ? "Voir le reçu (PDF)"
                    : "Faire le reçu (PDF)"}
                </a>
                {canReceipt && canEmail ? (
                  <AdminAction
                    action={actions.sendReceipt}
                    hidden={hidden}
                    label={
                      client.receiptEmailCount > 0
                        ? "Renvoyer le reçu par e-mail"
                        : "Envoyer le reçu par e-mail"
                    }
                    variant="outline"
                    size="sm"
                  />
                ) : null}
              </div>
            )}
            {canReceipt && client.email && !emailsEnabled ? (
              <p className="text-ink-faint mt-2 text-xs">
                L&apos;envoi par e-mail n&apos;est pas encore activé : vous
                pouvez télécharger le reçu et le transmettre sur WhatsApp.
              </p>
            ) : null}
          </div>
        </div>
      </Panel>

      <Panel title="Gérer la fiche">
        {edit.note ? (
          <p
            role="note"
            className={cn(
              "mb-3 rounded-md px-3 py-2 text-[0.8125rem]",
              edit.allowed
                ? "bg-brand-50 text-ink-soft"
                : "bg-warning-bg text-warning-text",
            )}
          >
            {edit.note}
          </p>
        ) : null}
        <div className="flex flex-wrap items-start gap-2">
          {!archived && edit.allowed ? (
            <Link
              href={editHref}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              Modifier
            </Link>
          ) : null}
          {!edit.allowed ? null : archived ? (
            <AdminAction
              action={actions.restore}
              hidden={hidden}
              label="Rétablir la fiche"
              variant="outline"
              size="sm"
            />
          ) : (
            <AdminAction
              action={actions.archive}
              hidden={hidden}
              label="Archiver"
              variant="ghost"
              size="sm"
              confirm={{
                title: "Archiver cette fiche ?",
                description:
                  "Elle quitte votre liste mais reste visible du propriétaire, avec le motif. Vous pourrez la rétablir.",
                confirmLabel: "Archiver",
                reasonLabel: "Motif de l'archivage",
                reasonRequired: true,
              }}
            />
          )}
          {actions.remove ? (
            <AdminAction
              action={actions.remove}
              hidden={hidden}
              label="Supprimer définitivement"
              variant="danger"
              size="sm"
              confirm={{
                title: "Supprimer cette fiche ?",
                description:
                  "La fiche et tout son historique sont effacés définitivement. Préférez l'archivage si vous voulez garder une trace.",
                confirmLabel: "Supprimer",
              }}
            />
          ) : null}
        </div>
      </Panel>
    </div>
  );
}
