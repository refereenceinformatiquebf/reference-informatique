import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { ClientForm } from "@/components/whatsapp-clients/client-form";
import { toFormValues } from "@/components/whatsapp-clients/form-values";
import { requireAdmin } from "@/lib/auth/dal";
import { updateAdminClientAction } from "@/lib/actions/admin/whatsapp-clients";
import {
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

export default async function EditAdminClientPage({
  params,
}: {
  params: Promise<{ id: string }>;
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
  const [found, used, emailsEnabled] = await Promise.all([
    getClient(actor, id),
    usedServices(actor),
    getEmailsEnabled(),
  ]);
  if (!found || found.client.archivedAt) notFound();
  const { client } = found;

  return (
    <>
      <AdminHeader
        back={{
          href: `/admin/clients-whatsapp/${client.id}`,
          label: "Retour à la fiche",
        }}
        title={`Modifier ${fullName(client)}`}
        subtitle="Corrigez une faute de frappe ou complétez la fiche."
      />
      <Panel className="max-w-3xl">
        <ClientForm
          action={updateAdminClientAction}
          mode="edit"
          values={toFormValues(client)}
          suggestions={suggestServices(used)}
          today={todayIso()}
          emailsEnabled={emailsEnabled}
          detailBase="/admin/clients-whatsapp"
          cancelHref={`/admin/clients-whatsapp/${client.id}`}
          receiptNumber={client.receiptNumber}
        />
      </Panel>
    </>
  );
}
