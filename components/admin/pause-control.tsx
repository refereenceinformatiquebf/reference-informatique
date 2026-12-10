import { AdminAction } from "@/components/admin/admin-action";
import type { ActionResult } from "@/lib/admin/action";
import type { Day } from "@/lib/availability/rules";

type Action = (
  state: ActionResult,
  formData: FormData,
) => Promise<ActionResult>;

/** Le bouton du propriétaire à côté de l'état d'un assistant : « Mettre en pause » ou « Réactiver ». */
export function PauseControl({
  assistant,
  away,
  today,
  pauseAction,
  resumeAction,
}: {
  assistant: { id: string; name: string };
  /** En pause ou absent aujourd'hui. */
  away: boolean;
  today: Day;
  pauseAction: Action;
  resumeAction: Action;
}) {
  if (away) {
    return (
      <AdminAction
        action={resumeAction}
        hidden={{ assistantId: assistant.id }}
        label="Réactiver"
        variant="primary"
        confirm={{
          title: `Réactiver ${assistant.name} ?`,
          description: `Les commandes à relancer reviennent à ${assistant.name} dès maintenant, avec la liste de ce qui attend.`,
          confirmLabel: "Réactiver",
        }}
      />
    );
  }
  return (
    <AdminAction
      action={pauseAction}
      hidden={{ assistantId: assistant.id }}
      label="Mettre en pause"
      variant="outline"
      confirm={{
        title: `Mettre ${assistant.name} en pause ?`,
        description: `Les commandes à relancer arrivent chez vous au lieu de chez ${assistant.name}. Son espace reste accessible.`,
        confirmLabel: "Mettre en pause",
        dateLabel: "Jusqu'au (vide : jusqu'à ce que vous réactiviez)",
        dateMin: today,
        reasonLabel: "Motif (facultatif)",
      }}
    />
  );
}
