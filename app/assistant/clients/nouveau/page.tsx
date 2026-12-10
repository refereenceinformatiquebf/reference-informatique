import type { Metadata } from "next";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { ClientForm } from "@/components/whatsapp-clients/client-form";
import { EMPTY_CLIENT_VALUES } from "@/components/whatsapp-clients/form-values";
import { EmailPreview } from "@/components/whatsapp-clients/email-preview";
import { requireAssistantView } from "@/lib/auth/dal";
import { createClientAction } from "@/lib/actions/assistant/clients";
import { renderWhatsappClientConfirmationPreview } from "@/lib/email/send";
import { suggestServices, todayIso } from "@/lib/whatsapp-clients/rules";
import {
  getEmailsEnabled,
  usedServices,
  type StaffActor,
} from "@/lib/whatsapp-clients/server";

export const metadata: Metadata = { title: "Nouveau client WhatsApp" };
export const dynamic = "force-dynamic";

export default async function NewAssistantClientPage() {
  const assistant = await requireAssistantView();
  const actor: StaffActor = {
    id: assistant.id,
    email: assistant.email,
    name: assistant.name,
    role: "ASSISTANT",
  };
  const today = todayIso();
  const [used, emailsEnabled] = await Promise.all([
    usedServices(actor),
    getEmailsEnabled(),
  ]);
  const preview = emailsEnabled
    ? await renderWhatsappClientConfirmationPreview({
        firstName: "Awa",
        serviceName: "Activation de Windows 11",
        amountPaid: 4000,
        servedOn: new Date(`${today}T00:00:00Z`),
      })
    : null;

  return (
    <>
      <AdminHeader
        back={{ href: "/assistant/clients", label: "Mes clients" }}
        title="Nouveau client WhatsApp"
        subtitle="Un client que vous avez guidé sur WhatsApp : son identité, son téléphone, son e-mail et le service qu'il a payé."
      />
      <div className="flex max-w-3xl flex-col gap-6">
        <Panel>
          <ClientForm
            action={createClientAction}
            mode="create"
            values={EMPTY_CLIENT_VALUES(today)}
            suggestions={suggestServices(used)}
            today={today}
            emailsEnabled={emailsEnabled}
            detailBase="/assistant/clients"
            cancelHref="/assistant/clients"
          />
        </Panel>
        {preview ? (
          <Panel title="Le message envoyé au client">
            <EmailPreview
              title="l'e-mail de confirmation"
              subject={preview.subject}
              html={preview.html}
            />
          </Panel>
        ) : null}
      </div>
    </>
  );
}
