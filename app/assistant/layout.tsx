import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getAssistantPreview, requireAssistantView } from "@/lib/auth/dal";
import { signOut } from "@/lib/actions/auth";
import { stopPreviewAction } from "@/lib/actions/preview";
import { getFollowUps } from "@/lib/assistant/queries";
import { getLowStock } from "@/lib/stock/alerts";
import { buildAssistantAlerts, buildAssistantNav } from "@/lib/assistant/nav";
import { AdminShell } from "@/components/admin/admin-shell";
import { AssistantPreviewBanner } from "@/components/admin/assistant-preview-banner";

export const metadata: Metadata = {
  title: { default: "Assistant", template: "%s — Assistant" },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Espace de l'assistant (mini-administrateur) : même cadre que l'administration, menu
 * réduit aux huit entrées utiles. Le rôle est revérifié ici, dans chaque page et dans chaque
 * action : masquer un lien ne protège rien, c'est le serveur qui décide.
 *
 * Aperçu (« voir comme ») : le propriétaire voit l'espace de l'assistant tel qu'il est, mais tout
 * le contenu est dans un <fieldset disabled> (boutons et champs inertes, clavier compris) ET les
 * actions refusent un administrateur (requireAssistant) : lecture seule garantie par le serveur.
 */
export default async function AssistantLayout({
  children,
}: {
  children: ReactNode;
}) {
  const assistant = await requireAssistantView();
  const preview = await getAssistantPreview();
  const [followUps, lowStock] = await Promise.all([
    getFollowUps().then((rows) => rows.length),
    getLowStock(),
  ]);

  return (
    <AdminShell
      space="assistant"
      groups={buildAssistantNav(followUps, lowStock.length)}
      alerts={buildAssistantAlerts(followUps, lowStock)}
      mode="absent"
      admin={{
        name: assistant.name || assistant.email || "Assistant",
        email: assistant.email ?? "",
      }}
      signOutAction={preview ? stopPreviewAction : signOut}
      signOutLabel={preview ? "Quitter l'aperçu" : undefined}
    >
      {preview ? (
        <>
          <AssistantPreviewBanner
            name={preview.assistantName}
            stopAction={stopPreviewAction}
          />
          <fieldset
            disabled
            data-apercu="lecture-seule"
            className="m-0 min-w-0 border-0 p-0"
          >
            {children}
          </fieldset>
        </>
      ) : (
        children
      )}
    </AdminShell>
  );
}
