import { ActionButton } from "@/components/admin/ui";
import { startPreviewAction } from "@/lib/actions/admin/preview";

/**
 * « Voir comme Alex » : ouvre l'espace de l'assistant tel qu'il le voit, en lecture seule. Un
 * vrai formulaire (action serveur), pas un simple lien : l'ouverture est contrôlée et journalisée.
 */
export function ViewAsButton({
  assistantId,
  name,
}: {
  assistantId: string;
  name: string;
}) {
  const first = name.trim().split(/\s+/)[0] || "l'assistant";
  return (
    <form action={startPreviewAction}>
      <input type="hidden" name="assistantId" value={assistantId} />
      <ActionButton type="submit" variant="secondary" size="sm">
        Voir comme {first}
      </ActionButton>
    </form>
  );
}
