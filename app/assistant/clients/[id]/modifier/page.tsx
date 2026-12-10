import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { ClientForm } from "@/components/whatsapp-clients/client-form";
import { toFormValues } from "@/components/whatsapp-clients/form-values";
import { requireAssistantView } from "@/lib/auth/dal";
import { updateClientAction } from "@/lib/actions/assistant/clients";
import {
  editStatus,
  fullName,
  isClientId,
  suggestServices,
  todayIso,
} from "@/lib/whatsapp-clients/rules";
import {
  getClient,
  getEmailsEnabled,
  usedServices,
  type StaffActor,
} from "@/lib/whatsapp-clients/server";

export const metadata: Metadata = { title: "Modifier un client WhatsApp" };
export const dynamic = "force-dynamic";

export default async function EditAssistantClientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const assistant = await requireAssistantView();
  const { id } = await params;
  if (!isClientId(id)) notFound();

  const actor: StaffActor = {
    id: assistant.id,
    email: assistant.email,
    name: assistant.name,
    role: "ASSISTANT",
  };
  const [found, used, emailsEnabled] = await Promise.all([
    getClient(actor, id),
    usedServices(actor),
    getEmailsEnabled(),
  ]);
  // Fiche d'un autre assistant, inexistante ou archivée : pas de formulaire.
  if (!found || found.client.archivedAt) notFound();
  const { client } = found;
  const edit = editStatus(actor, client);
  // Plus de 24 h depuis l'enregistrement : pas de formulaire non plus (le serveur refuse de toute façon).
  if (!edit.allowed) {
    return (
      <>
        <AdminHeader
          back={{
            href: `/assistant/clients/${client.id}`,
            label: "Retour à la fiche",
          }}
          title={fullName(client)}
          subtitle="Cette fiche n'est plus modifiable."
        />
        <Panel className="max-w-3xl">
          <p role="note" className="text-ink-soft text-sm">
            {edit.note}
          </p>
        </Panel>
      </>
    );
  }

  return (
    <>
      <AdminHeader
        back={{
          href: `/assistant/clients/${client.id}`,
          label: "Retour à la fiche",
        }}
        title={`Modifier ${fullName(client)}`}
        subtitle="Corrigez une faute de frappe ou complétez la fiche."
      />
      <Panel className="max-w-3xl">
        <ClientForm
          action={updateClientAction}
          mode="edit"
          values={toFormValues(client)}
          suggestions={suggestServices(used)}
          today={todayIso()}
          emailsEnabled={emailsEnabled}
          detailBase="/assistant/clients"
          cancelHref={`/assistant/clients/${client.id}`}
          receiptNumber={client.receiptNumber}
          editNote={edit.note}
        />
      </Panel>
    </>
  );
}
