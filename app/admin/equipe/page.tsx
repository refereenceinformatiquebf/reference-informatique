import type { Metadata } from "next";
import {
  ActionButton,
  AdminHeader,
  EmptyState,
  Panel,
} from "@/components/admin/ui";
import { AdminAction } from "@/components/admin/admin-action";
import { AssistantCard } from "@/components/admin/team-overview";
import { ViewAsButton } from "@/components/admin/view-as-button";
import { IconGroupe } from "@/components/icons";
import { requireAdmin } from "@/lib/auth/dal";
import { getTeamOverview } from "@/lib/team/queries";
import { removeAssistantAction } from "@/lib/actions/admin/team";
import {
  pauseAssistantAction,
  resumeAssistantAction,
} from "@/lib/actions/admin/availability";
import { PauseControl } from "@/components/admin/pause-control";
import { absentUntil, dayOf } from "@/lib/availability/rules";
import { AddAssistantForm } from "./add-assistant-form";

export const metadata: Metadata = { title: "Équipe" };
export const dynamic = "force-dynamic";

export default async function AdminTeamPage() {
  await requireAdmin();
  const assistants = await getTeamOverview();
  const today = dayOf(new Date());

  return (
    <>
      <AdminHeader
        title="Équipe"
        subtitle="Vos assistants : ce qu'ils ont créé et relancé. Ils ne voient que les commandes à relancer et leurs propres commandes manuelles."
      />

      <div className="flex flex-col gap-6">
        {assistants.length === 0 ? (
          <Panel>
            <EmptyState
              icon={<IconGroupe />}
              title="Aucun assistant pour l'instant"
              description="Ajoutez une personne ci-dessous : elle pourra relancer les clients et créer des commandes manuelles, sans rien voir d'autre."
            />
          </Panel>
        ) : (
          assistants.map((assistant) => (
            <AssistantCard
              key={assistant.id}
              assistant={assistant}
              availabilityControls={
                <PauseControl
                  assistant={assistant}
                  away={!!absentUntil(assistant.absences ?? [], today)}
                  today={today}
                  pauseAction={pauseAssistantAction}
                  resumeAction={resumeAssistantAction}
                />
              }
              actions={
                <>
                  <ViewAsButton
                    assistantId={assistant.id}
                    name={assistant.name}
                  />
                  <ActionButton
                    href="/admin/licences-assistant#ajouter"
                    variant="secondary"
                    size="sm"
                  >
                    Ajouter des licences
                  </ActionButton>
                  <ActionButton
                    href={"/admin/equipe/" + assistant.id}
                    variant="secondary"
                    size="sm"
                  >
                    Tableau de bord
                  </ActionButton>
                  <AdminAction
                    action={removeAssistantAction}
                    hidden={{ profileId: assistant.id }}
                    label="Retirer"
                    variant="ghost"
                    confirm={{
                      title: `Retirer ${assistant.name} de l'équipe ?`,
                      description:
                        "Cette personne perd l'accès à l'espace assistant. Son compte client reste, et les commandes qu'elle a créées aussi.",
                      confirmLabel: "Retirer",
                      reasonLabel: "Motif (journalisé)",
                      reasonRequired: true,
                    }}
                  />
                </>
              }
            />
          ))
        )}

        <Panel title="Ajouter un assistant">
          <AddAssistantForm />
        </Panel>
      </div>
    </>
  );
}
