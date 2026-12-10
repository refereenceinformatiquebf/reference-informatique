import type { Metadata } from "next";
import { pageParam } from "@/components/admin/ui";
import { AdminWhatsappClientsView } from "@/components/admin/whatsapp-clients-view";
import { requireAdmin } from "@/lib/auth/dal";
import { setClientEmailsEnabledAction } from "@/lib/actions/admin/whatsapp-clients";
import {
  renderWhatsappClientConfirmationPreview,
  renderWhatsappClientReceiptPreview,
} from "@/lib/email/send";
import { parseClientFilters, todayIso } from "@/lib/whatsapp-clients/rules";
import {
  getEmailsEnabled,
  listAuthors,
  listClients,
  type StaffActor,
} from "@/lib/whatsapp-clients/server";

export const metadata: Metadata = { title: "Clients WhatsApp" };
export const dynamic = "force-dynamic";

/** La base « Clients WhatsApp » vue par le propriétaire : toutes les fiches de tous les assistants. */
export default async function AdminWhatsappClientsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const filters = parseClientFilters(params);

  const actor: StaffActor = {
    id: admin.id,
    email: admin.email,
    name: admin.name,
    role: "ADMIN",
  };
  const today = todayIso();
  const [clients, everything, authors, emailsEnabled, confirmation, receipt] =
    await Promise.all([
      listClients(actor, filters),
      listClients(actor, { state: "all" }),
      listAuthors(),
      getEmailsEnabled(),
      renderWhatsappClientConfirmationPreview({
        firstName: "Awa",
        serviceName: "Activation de Windows 11",
        amountPaid: 4000,
        servedOn: new Date(`${today}T00:00:00Z`),
      }),
      renderWhatsappClientReceiptPreview({
        firstName: "Awa",
        serviceName: "Activation de Windows 11",
        amountPaid: 4000,
        receiptNumber: "REC-2026-000123",
      }),
    ]);

  const counts = new Map<string, number>();
  for (const client of everything) {
    counts.set(client.serviceName, (counts.get(client.serviceName) ?? 0) + 1);
  }
  const services = Array.from(counts).sort((a, b) => b[1] - a[1]);

  return (
    <AdminWhatsappClientsView
      clients={clients}
      authors={authors}
      services={services}
      filters={filters}
      page={pageParam(params.page)}
      emailsEnabled={emailsEnabled}
      switchAction={setClientEmailsEnabledAction}
      confirmation={confirmation}
      receipt={receipt}
      now={new Date()}
    />
  );
}
