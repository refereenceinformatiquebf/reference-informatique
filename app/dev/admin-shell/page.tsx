import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import {
  ActionButton,
  AdminHeader,
  Panel,
  StatTile,
} from "@/components/admin/ui";
import { IconPlus, IconPortefeuille } from "@/components/icons";
import {
  buildAdminAlerts,
  buildAdminNav,
  type PaymentMode,
} from "@/lib/admin/nav";

/**
 * Fixtures de la coque d'administration : même cadre que /admin, mais avec de
 * fausses données et sans connexion. Exclue de la production.
 *
 *   /dev/admin-shell                 cadre avec des alertes
 *   /dev/admin-shell?vide=1          rien à traiter
 *   /dev/admin-shell?mode=test       pastille TEST (aussi : live, inconnu, absent)
 *   /dev/admin-shell?page=commandes  entrée active du menu (commandes, clients, parametres…)
 */
const MODES: PaymentMode[] = ["live", "test", "inconnu", "absent"];

async function noopSignOut() {
  "use server";
}

export default async function AdminShellFixturePage({
  searchParams,
}: PageProps<"/dev/admin-shell">) {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  const params = await searchParams;
  const empty = params.vide === "1";
  const requested = Array.isArray(params.mode) ? params.mode[0] : params.mode;
  const mode = MODES.find((value) => value === requested) ?? "live";
  const pageParam = Array.isArray(params.page) ? params.page[0] : params.page;
  const activePath = pageParam ? `/admin/${pageParam}` : "/admin";

  const counts = empty
    ? {
        quotes: 0,
        messages: 0,
        deliveries: 0,
        toPrepare: 0,
        enRoute: 0,
        whatsapp: 0,
      }
    : {
        quotes: 2,
        messages: 1,
        deliveries: 4,
        toPrepare: 3,
        enRoute: 1,
        whatsapp: 5,
      };

  return (
    <AdminShell
      groups={buildAdminNav(counts)}
      alerts={buildAdminAlerts(counts)}
      mode={mode}
      activePath={activePath}
      admin={{ name: "Aïssata Ouédraogo", email: "aissata@exemple.com" }}
      signOutAction={noopSignOut}
    >
      <AdminHeader
        title="Cadre d'administration"
        subtitle="Fixtures — menu latéral, recherche, cloche, profil"
        actions={
          <>
            <ActionButton
              href="#"
              variant="secondary"
              icon={<IconPortefeuille />}
            >
              Paiements
            </ActionButton>
            <ActionButton href="#" variant="primary" icon={<IconPlus />}>
              Nouvelle commande
            </ActionButton>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Aujourd'hui" value="12 500" tone="tint" />
        <StatTile label="7 jours" value="84 000" tone="tint" />
        <StatTile label="Commandes" value="248" />
        <StatTile label="À traiter" value="3" tone="alert" />
      </div>
      <Panel title="Contenu de la page" className="mt-6">
        <p className="text-ink-soft text-sm">
          Ici s&apos;affiche le contenu de chaque page d&apos;administration.
        </p>
      </Panel>
    </AdminShell>
  );
}
