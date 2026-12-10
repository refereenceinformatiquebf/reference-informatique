import type { Metadata } from "next";
import { paramText } from "@/components/admin/ui";
import { AssistantClientsView } from "@/components/assistant/clients-view";
import { requireAssistantView } from "@/lib/auth/dal";
import { summarizeClients } from "@/lib/whatsapp-clients/rules";
import {
  getEmailsEnabled,
  listClients,
  type StaffActor,
} from "@/lib/whatsapp-clients/server";

export const metadata: Metadata = { title: "Mes clients WhatsApp" };
export const dynamic = "force-dynamic";

/** Les clients WhatsApp enregistrés par cet assistant, et seulement eux. */
export default async function AssistantClientsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const assistant = await requireAssistantView();
  const params = await searchParams;
  const q = paramText(params.q);
  const archived = paramText(params.etat) === "archivees";

  const actor: StaffActor = {
    id: assistant.id,
    email: assistant.email,
    name: assistant.name,
    role: "ASSISTANT",
  };
  const [everything, shown, emailsEnabled] = await Promise.all([
    listClients(actor, { state: "all" }),
    listClients(actor, { q, state: archived ? "archived" : "active" }),
    getEmailsEnabled(),
  ]);

  return (
    <AssistantClientsView
      summary={summarizeClients(everything)}
      shown={shown}
      q={q}
      archived={archived}
      emailsEnabled={emailsEnabled}
      now={new Date()}
    />
  );
}
