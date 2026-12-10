import { SegmentedLinks } from "@/components/admin/ui";

/** Onglets du propriétaire pour un assistant : tableau de bord, commission, licences distribuées. */
export function AssistantTabs({
  assistantId,
  active,
}: {
  assistantId: string;
  active: "tableau" | "commission";
}) {
  return (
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
  );
}
