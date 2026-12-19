import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton, AdminHeader, Panel } from "@/components/admin/ui";
import { startTestModeAction } from "@/lib/actions/admin/test-mode";
import { stopTestModeAction } from "@/lib/actions/test-mode";
import { KEYS } from "@/lib/catalog/keys";
import { productPath } from "@/lib/catalog/paths";
import { getVisitorCountry, isOwnerTestMode } from "@/lib/geo";

export const metadata: Metadata = { title: "Mode test (Burkina)" };
export const dynamic = "force-dynamic";

export default async function AdminTestModePage() {
  const active = await isOwnerTestMode();
  const country = await getVisitorCountry();

  return (
    <>
      <AdminHeader
        title="Mode test (Burkina)"
        subtitle="Essayer le vrai parcours de commande des clés depuis n'importe quel pays."
      />
      <div className="flex flex-col gap-6">
        <Panel
          title={active ? "Mode test activé" : "Mode test désactivé"}
          subtitle={
            active
              ? "Le site vous voit comme un visiteur du Burkina Faso."
              : `Le site vous voit depuis : ${country ?? "pays inconnu"}.`
          }
        >
          <div className="text-ink-soft flex flex-col gap-3 text-sm leading-relaxed">
            <p>
              Les clés sont réservées au Burkina Faso : hors du pays, la page
              s&apos;affiche mais sans le formulaire de commande. En mode test,
              <strong className="text-ink">
                {" "}
                vous seul (connecté ici) voyez le formulaire, la liste des clés
                dans la boutique et le paiement
              </strong>
              , comme un client du Burkina. Les autres visiteurs ne voient
              aucune différence.
            </p>
            <ul className="list-disc pl-5">
              <li>
                Une commande passée en mode test est une <strong>vraie</strong>{" "}
                commande, marquée « Commande d&apos;essai » dans sa note.
                Annulez-la ensuite (« Annuler la commande » dans sa fiche).
              </li>
              <li>
                Vous recevez les mêmes e-mails que pour un vrai client (commande
                créée, paiement reçu). Aucun événement n&apos;est envoyé à Meta.
              </li>
              <li>
                Le mode s&apos;arrête tout seul au bout de 12 heures, ou avec le
                bouton « Arrêter » du bandeau orange affiché sur le site.
              </li>
            </ul>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            {active ? (
              <form action={stopTestModeAction}>
                <ActionButton type="submit" variant="primary">
                  Arrêter le mode test
                </ActionButton>
              </form>
            ) : (
              <form action={startTestModeAction}>
                <ActionButton type="submit" variant="primary">
                  Activer le mode test
                </ActionButton>
              </form>
            )}
          </div>
        </Panel>

        <Panel
          title="Pages à essayer"
          subtitle="Ouvrez-les sur ce navigateur après avoir activé le mode."
        >
          <ul className="divide-line divide-y text-sm">
            {KEYS.map((key) => (
              <li
                key={key.slug}
                className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
              >
                <span className="text-ink min-w-0 font-medium">{key.name}</span>
                <Link
                  href={productPath(key.slug)}
                  target="_blank"
                  className="text-brand-text underline underline-offset-4"
                >
                  Ouvrir la page
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
