import { AdminAction } from "@/components/admin/admin-action";
import { Panel, StatusBadge } from "@/components/admin/ui";
import { EmailPreview } from "./email-preview";
import type { ActionResult } from "@/lib/admin/action";

type Preview = { subject: string; html: string };

/**
 * Interrupteur du propriétaire pour l'e-mail aux clients WhatsApp (confirmation ET reçu), avec
 * l'aperçu EXACT des deux messages. Éteint par défaut : rien ne part tant qu'il n'a pas relu les
 * messages et allumé l'interrupteur.
 */
export function EmailSwitchPanel({
  enabled,
  action,
  confirmation,
  receipt,
}: {
  enabled: boolean;
  action: (state: ActionResult, formData: FormData) => Promise<ActionResult>;
  confirmation: Preview;
  receipt: Preview;
}) {
  return (
    <Panel
      title="E-mails aux clients"
      subtitle="Confirmation du service et reçu, avec la présentation de nos autres services."
      actions={
        <StatusBadge
          label={enabled ? "Envoi activé" : "Envoi éteint"}
          variant={enabled ? "success" : "neutral"}
        />
      }
    >
      <p className="text-ink-soft max-w-2xl text-sm">
        {enabled
          ? "Les assistants peuvent envoyer ces e-mails aux clients qui ont une adresse. Au plus 3 envois par client et par message, un par minute."
          : "Aucun e-mail ne part vers les clients tant que ce réglage est éteint. Relisez les deux messages ci-dessous avant de l'allumer."}
      </p>
      <div className="mt-3">
        {enabled ? (
          <AdminAction
            action={action}
            hidden={{ enabled: "off" }}
            label="Éteindre l'envoi d'e-mails"
            variant="outline"
            size="sm"
          />
        ) : (
          <AdminAction
            action={action}
            hidden={{ enabled: "on" }}
            label="Activer l'envoi d'e-mails"
            size="sm"
            confirm={{
              title: "Activer l'envoi d'e-mails aux clients ?",
              description:
                "Avez-vous relu les deux messages ? Une fois activé, les assistants pourront écrire aux clients enregistrés avec une adresse e-mail.",
              confirmLabel: "Oui, activer",
            }}
          />
        )}
      </div>
      <div className="border-line mt-4 grid gap-1 border-t pt-3 sm:grid-cols-2">
        <EmailPreview
          title="l'e-mail de confirmation"
          subject={confirmation.subject}
          html={confirmation.html}
        />
        <EmailPreview
          title="l'e-mail de reçu"
          subject={receipt.subject}
          html={receipt.html}
        />
      </div>
      <p className="text-ink-faint mt-1 text-xs">
        Exemples avec « Awa » et « Activation de Windows 11 » : chaque client
        reçoit le même message avec ses propres informations.
      </p>
    </Panel>
  );
}
