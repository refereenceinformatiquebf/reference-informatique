import { ActionButton, SegmentedLinks } from "@/components/admin/ui";
import { ViewAsButton } from "@/components/admin/view-as-button";

/**
 * Onglets du propriétaire pour un assistant (tableau de bord, commission, licences distribuées),
 * avec les deux gestes qu'il fait le plus souvent : voir l'espace comme l'assistant le voit, et
 * ajouter des licences au stock.
 */
export function AssistantTabs({
  assistantId,
  name,
  active,
}: {
  assistantId: string;
  name: string;
  active: "tableau" | "commission";
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <SegmentedLinks
        label="Sections de l'assistant"
        items={[
          {
            href: `/admin/equipe/${assistantId}`,
            label: "Tableau de bord",
            active: active === "tableau",
          },
          {
            href: `/admin/equipe/${assistantId}/commission`,
            label: "Commission",
            active: active === "commission",
          },
          {
            href: `/admin/licences-assistant?assistant=${assistantId}`,
            label: "Licences distribuées",
            active: false,
          },
        ]}
      />
      <div className="flex flex-wrap items-center gap-2">
        <ViewAsButton assistantId={assistantId} name={name} />
        <ActionButton
          href="/admin/licences-assistant#ajouter"
          variant="secondary"
          size="sm"
        >
          Ajouter des licences
        </ActionButton>
      </div>
    </div>
  );
}
