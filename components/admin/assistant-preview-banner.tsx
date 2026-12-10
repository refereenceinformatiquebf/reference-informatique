import { ActionButton } from "@/components/admin/ui";

/**
 * Bandeau affiché en haut de l'espace d'un assistant quand le propriétaire le regarde en aperçu
 * (« voir comme »). Il dit clairement où l'on est et que rien ne peut être modifié, et donne la
 * sortie. Vit côté administration car il pointe vers elle ; le cadre de l'assistant l'utilise
 * sans jamais écrire d'adresse d'administration lui-même.
 */
export function AssistantPreviewBanner({
  name,
  stopAction,
}: {
  name: string;
  stopAction: () => Promise<void>;
}) {
  return (
    <section
      aria-label={`Aperçu de l'espace de ${name}`}
      className="border-warning bg-warning-bg mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 sm:p-5"
    >
      <div className="min-w-0">
        <p className="text-warning-text font-semibold">
          Aperçu : vous voyez l&apos;espace de {name}
        </p>
        <p className="text-ink-soft mt-1 text-sm">
          Exactement ce qu&apos;il voit, avec ses chiffres. Lecture seule : les
          boutons d&apos;action sont désactivés, rien n&apos;est modifié ni
          envoyé.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton
          href="/admin/licences-assistant#ajouter"
          variant="secondary"
          size="sm"
        >
          Ajouter des licences
        </ActionButton>
        <form action={stopAction}>
          <ActionButton type="submit" variant="primary" size="sm">
            Quitter l&apos;aperçu
          </ActionButton>
        </form>
      </div>
    </section>
  );
}
