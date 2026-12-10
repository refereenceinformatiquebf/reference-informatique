import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminHeader } from "@/components/admin/ui";
import { ClientActions } from "@/components/whatsapp-clients/client-actions";
import { ClientDetail } from "@/components/whatsapp-clients/client-detail";
import { EmailPreview } from "@/components/whatsapp-clients/email-preview";
import { FicheStockPanel } from "@/components/stock/fiche-stock-panel";
import { itemsForClient } from "@/lib/stock/server";
import { requireAssistantView } from "@/lib/auth/dal";
import {
  archiveClientAction,
  markContactedAction,
  restoreClientAction,
  sendClientEmailAction,
  sendClientReceiptAction,
} from "@/lib/actions/assistant/clients";
import { renderWhatsappClientConfirmationPreview } from "@/lib/email/send";
import { flashMessage } from "@/lib/whatsapp-clients/actions-core";
import {
  editStatus,
  fullName,
  isClientId,
  paramFlash,
} from "@/lib/whatsapp-clients/rules";
import {
  getClient,
  getEmailsEnabled,
  type StaffActor,
} from "@/lib/whatsapp-clients/server";

export const metadata: Metadata = { title: "Fiche client WhatsApp" };
export const dynamic = "force-dynamic";

export default async function AssistantClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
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
  const [found, emailsEnabled] = await Promise.all([
    getClient(actor, id),
    getEmailsEnabled(),
  ]);
  // Fiche d'un autre assistant ou inexistante : la même page « introuvable ».
  if (!found) notFound();
  const { client, events } = found;
  // Lecture tolérante : si le stock n'est pas encore installé, la fiche s'affiche quand même.
  const stockItems = await itemsForClient(actor, id).catch(() => []);
  const flash = flashMessage(paramFlash((await searchParams).ok));

  const preview =
    emailsEnabled && client.email
      ? await renderWhatsappClientConfirmationPreview({
          firstName: client.firstName,
          serviceName: client.serviceName,
          amountPaid: client.amountPaid,
          servedOn: client.servedOn,
        })
      : null;

  return (
    <>
      <AdminHeader
        back={{ href: "/assistant/clients", label: "Mes clients" }}
        title={fullName(client)}
        subtitle={client.serviceName}
      />
      {flash ? (
        <p
          role="status"
          className="bg-success-bg text-success-text mb-5 rounded-md px-4 py-3 text-sm"
        >
          {flash}
        </p>
      ) : null}
      <div className="max-w-3xl">
        <ClientDetail
          client={client}
          events={events}
          emailsEnabled={emailsEnabled}
        >
          <ClientActions
            client={client}
            emailsEnabled={emailsEnabled}
            receiptHref={`/api/recu/client/${client.id}`}
            editHref={`/assistant/clients/${client.id}/modifier`}
            edit={editStatus(actor, client)}
            actions={{
              contacted: markContactedAction,
              sendEmail: sendClientEmailAction,
              sendReceipt: sendClientReceiptAction,
              archive: archiveClientAction,
              restore: restoreClientAction,
            }}
          />
          <FicheStockPanel
            items={stockItems}
            distributeHref={(kind) =>
              `/assistant/licences?fiche=${client.id}&type=${kind}`
            }
          />
          {preview ? (
            <div className="border-line bg-paper shadow-card rounded-2xl border p-4 sm:p-6">
              <EmailPreview
                title="le message que recevra ce client"
                subject={preview.subject}
                html={preview.html}
              />
            </div>
          ) : null}
        </ClientDetail>
      </div>
    </>
  );
}
