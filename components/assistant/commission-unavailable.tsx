import { AdminHeader, EmptyState } from "@/components/admin/ui";
import { IconPortefeuille } from "@/components/icons";

/** Affiché quand la commission ne peut pas être lue (tables pas encore installées) : jamais une page d'erreur. */
export function CommissionUnavailable({
  title,
  back,
}: {
  title: string;
  back?: { href: string; label: string };
}) {
  return (
    <>
      <AdminHeader title={title} back={back} />
      <div className="border-line bg-paper rounded-2xl border">
        <EmptyState
          icon={<IconPortefeuille />}
          title="La commission n'est pas encore disponible"
          description="Elle sera prête dès que l'installation sera terminée. Réessayez dans un instant."
        />
      </div>
    </>
  );
}
