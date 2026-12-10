import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminHeader } from "@/components/admin/ui";
import { ClientActions } from "@/components/whatsapp-clients/client-actions";
import { ClientDetail } from "@/components/whatsapp-clients/client-detail";
import { EmailPreview } from "@/components/whatsapp-clients/email-preview";
import { FicheStockPanel } from "@/components/stock/fiche-stock-panel";
import { itemsForClient } from "@/lib/stock/server";
import { requireAdmin } from "@/lib/auth/dal";
import {
  archiveClientAdminAction,
  deleteClientAdminAction,
  markContactedAdminAction,
  restoreClientAdminAction,
  sendClientEmailAdminAction,
  sendClientReceiptAdminAction,
} from "@/lib/actions/admin/whatsapp-clients";
import { renderWhatsappClientConfirmationPreview } from "@/lib/email/send";
import { flashMessage } from "@/lib/whatsapp-clients/actions-core";
import { fullName, isClientId, paramFlash } from "@/lib/whatsapp-clients/rules";
import {
  getClient,
  getEmailsEnabled,
  type StaffActor,
} from "@/lib/whatsapp-clients/server";

export const metadata: Metadata = { title: "Fiche client WhatsApp" };
export const dynamic = "force-dynamic";

export default async function AdminClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const { id } = await params;
  if (!isClientId(id)) notFound();

  const actor: StaffActor = {
    id: admin.id,
    email: admin.email,
    name: admin.name,
    role: "ADMIN",
  };
  const [found, emailsEnabled] = await Promise.all([
    getClient(actor, id),
    getEmailsEnabled(),
  ]);
  if (!found) notFound();
  const { client, events } = found;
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
        back={{ href: "/admin/clients-whatsapp", label: "Clients WhatsApp" }}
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
          showAuthor
        >
          <ClientActions
            client={client}
            emailsEnabled={emailsEnabled}
            receiptHref={`/api/recu/client/${client.id}`}
            editHref={`/admin/clients-whatsapp/${client.id}/modifier`}
            actions={{
              contacted: markContactedAdminAction,
              sendEmail: sendClientEmailAdminAction,
              sendReceipt: sendClientReceiptAdminAction,
              archive: archiveClientAdminAction,
              restore: restoreClientAdminAction,
              remove: deleteClientAdminAction,
            }}
          />
          <FicheStockPanel items={stockItems} />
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
