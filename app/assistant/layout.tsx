import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireAssistant } from "@/lib/auth/dal";
import { signOut } from "@/lib/actions/auth";
import { getFollowUps } from "@/lib/assistant/queries";
import { buildAssistantAlerts, buildAssistantNav } from "@/lib/assistant/nav";
import { AdminShell } from "@/components/admin/admin-shell";

export const metadata: Metadata = {
  title: { default: "Assistant", template: "%s — Assistant" },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Espace de l'assistant (mini-administrateur) : même cadre que l'administration, menu
 * réduit à trois entrées. Le rôle est revérifié ici, dans chaque page et dans chaque
 * action (requireAssistant) : masquer un lien ne protège rien, c'est le serveur qui décide.
 */
export default async function AssistantLayout({
  children,
}: {
  children: ReactNode;
}) {
  const assistant = await requireAssistant();
  const followUps = (await getFollowUps()).length;

  return (
    <AdminShell
      space="assistant"
      groups={buildAssistantNav(followUps)}
      alerts={buildAssistantAlerts(followUps)}
      mode="absent"
      admin={{
        name: assistant.name || assistant.email || "Assistant",
        email: assistant.email ?? "",
      }}
      signOutAction={signOut}
    >
      {children}
    </AdminShell>
  );
}
