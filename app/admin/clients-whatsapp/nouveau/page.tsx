import type { Metadata } from "next";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { ClientForm } from "@/components/whatsapp-clients/client-form";
import { EMPTY_CLIENT_VALUES } from "@/components/whatsapp-clients/form-values";
import { requireAdmin } from "@/lib/auth/dal";
import { createAdminClientAction } from "@/lib/actions/admin/whatsapp-clients";
import { suggestServices, todayIso } from "@/lib/whatsapp-clients/rules";
import {
  getEmailsEnabled,
  usedServices,
  type StaffActor,
} from "@/lib/whatsapp-clients/server";

export const metadata: Metadata = { title: "Nouveau client WhatsApp" };
export const dynamic = "force-dynamic";

/** L'administrateur peut aussi enregistrer un client : la fiche est à son nom. */
export default async function NewAdminClientPage() {
  const admin = await requireAdmin();
  const actor: StaffActor = {
    id: admin.id,
    email: admin.email,
    name: admin.name,
    role: "ADMIN",
  };
  const today = todayIso();
  const [used, emailsEnabled] = await Promise.all([
    usedServices(actor),
    getEmailsEnabled(),
  ]);

  return (
    <>
      <AdminHeader
        back={{ href: "/admin/clients-whatsapp", label: "Clients WhatsApp" }}
        title="Nouveau client WhatsApp"
        subtitle="La fiche sera enregistrée à votre nom."
      />
      <Panel className="max-w-3xl">
        <ClientForm
          action={createAdminClientAction}
          mode="create"
          values={EMPTY_CLIENT_VALUES(today)}
          suggestions={suggestServices(used)}
          today={today}
          emailsEnabled={emailsEnabled}
          detailBase="/admin/clients-whatsapp"
          cancelHref="/admin/clients-whatsapp"
        />
      </Panel>
    </>
  );
}
