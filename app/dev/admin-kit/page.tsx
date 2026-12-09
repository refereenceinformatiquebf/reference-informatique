import { notFound } from "next/navigation";
import {
  IconCloche,
  IconCommande,
  IconDevis,
  IconGraphique,
  IconGroupe,
  IconMessage,
  IconPlus,
  IconPortefeuille,
  IconTelecharger,
  IconCle,
} from "@/components/icons";
import {
  ActionButton,
  AdminHeader,
  EmptyState,
  ListRow,
  ListRows,
  Money,
  Panel,
  ResponsiveTable,
  SegmentedLinks,
  SplitGrid,
  StatTile,
  StatusChip,
} from "@/components/admin/ui";

/**
 * Fixtures du système de design d'administration : chaque composant dans tous
 * ses états, avec de fausses données. Exclue de la production.
 */
export default function AdminKitFixturesPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return (
    <main className="bg-paper-raised min-h-dvh">
      <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <AdminHeader
          title="Système de design"
          subtitle="Fixtures de l'administration — fausses données"
          back={{ href: "/dev/emails", label: "Aperçu des e-mails" }}
          actions={
            <>
              <ActionButton
                href="#"
                variant="secondary"
                icon={<IconTelecharger />}
              >
                Exporter
              </ActionButton>
              <ActionButton href="#" variant="primary" icon={<IconPlus />}>
                Nouvelle commande
              </ActionButton>
            </>
          }
        />

        <div className="space-y-6">
          <Panel
            title="Boutons"
            subtitle="Principal, secondaire, discret, danger, petit, désactivé"
          >
            <div className="flex flex-wrap items-center gap-3">
              <ActionButton variant="primary" icon={<IconPlus />}>
                Créer un produit
              </ActionButton>
              <ActionButton variant="secondary" icon={<IconPortefeuille />}>
                Voir les paiements
              </ActionButton>
              <ActionButton variant="ghost">Annuler</ActionButton>
              <ActionButton variant="danger">Rembourser</ActionButton>
              <ActionButton variant="primary" size="sm">
                Valider
              </ActionButton>
              <ActionButton variant="primary" disabled>
                Indisponible
              </ActionButton>
            </div>
            <div className="mt-4 max-w-sm">
              <ActionButton variant="primary" fullWidth icon={<IconPlus />}>
                Pleine largeur (mobile)
              </ActionButton>
            </div>
          </Panel>

          <Panel
            title="Tuiles de chiffres"
            subtitle="Normale, teintée, à traiter, cliquable, grand montant, texte long"
            viewAll={{ href: "#", label: "Voir tout" }}
          >
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatTile
                label="Aujourd'hui"
                value={<Money amount={12500} />}
                icon={<IconPortefeuille />}
                trend={{ text: "+18 % vs hier", direction: "up" }}
                tone="tint"
              />
              <StatTile
                label="7 derniers jours"
                value={<Money amount={84000} />}
                icon={<IconGraphique />}
                trend={{ text: "-4 % vs semaine passée", direction: "down" }}
                tone="tint"
              />
              <StatTile
                label="Panier moyen"
                value={<Money amount={4500} />}
                hint="sur 30 jours"
                icon={<IconCommande />}
                trend={{ text: "stable", direction: "flat" }}
              />
              <StatTile
                label="Clés à préparer"
                value="3"
                hint="Livraison à faire"
                icon={<IconCle />}
                tone="alert"
                href="#"
              />
              <StatTile
                label="Depuis l'ouverture"
                value={<Money amount={123456789} />}
                hint="Un très grand montant ne déborde pas"
                icon={<IconPortefeuille />}
              />
              <StatTile
                label="Commandes payées sur les trente derniers jours en Afrique de l'Ouest"
                value="248"
              />
              <StatTile
                label="Devis à traiter"
                value="2"
                icon={<IconDevis />}
                href="#"
              />
              <StatTile
                label="Messages"
                value="0"
                icon={<IconMessage />}
                tone="success"
                hint="Tout est traité"
              />
            </div>
          </Panel>

          <SplitGrid>
            <Panel
              title="Commandes récentes"
              subtitle="Cercle vert = payée, gris = en attente, rouge = échouée"
              viewAll={{ href: "#", label: "Tout voir" }}
            >
              <ListRows label="Commandes récentes">
                <ListRow
                  tone="success"
                  icon={<IconPlus />}
                  title="RI-4K9X2A · Awa Traoré"
                  href="#"
                  meta="Pack Windows 11 & Office 365 · 9 déc. 2026, 10:42"
                  amount="+4 000 FCFA"
                  status={<StatusChip status="success" />}
                />
                <ListRow
                  tone="neutral"
                  icon={<IconCommande />}
                  title="RI-4K9W7B · Ibrahim Ouédraogo"
                  href="#"
                  meta="Pack Office 2024 Mac · Il y a 2 h"
                  amount="5 000 FCFA"
                  status={<StatusChip status="pending" />}
                  action={
                    <ActionButton variant="primary" size="sm" type="submit">
                      Valider le paiement
                    </ActionButton>
                  }
                />
                <ListRow
                  tone="danger"
                  icon={<IconCommande />}
                  title="RI-4K9V1C · Un nom de client vraiment très long qui doit être tronqué proprement"
                  href="#"
                  meta="Sage 100 Complet · Un libellé de produit assez long aussi"
                  amount="10 000 FCFA"
                  status={<StatusChip status="failed" />}
                />
                <ListRow
                  tone="brand"
                  icon={<IconCloche />}
                  title="RI-4K9T9D · Remboursée"
                  meta="Formation Technicien PC"
                  amount="15 000 FCFA"
                  status={<StatusChip status="refunded" />}
                />
              </ListRows>
            </Panel>

            <div className="space-y-6">
              <Panel title="États vides">
                <EmptyState
                  icon={<IconCommande />}
                  title="Aucune commande pour l'instant"
                  description="Dès qu'un client paie, sa commande apparaît ici avec un bouton pour la valider."
                  action={
                    <ActionButton
                      href="#"
                      variant="primary"
                      icon={<IconPlus />}
                    >
                      Créer une commande
                    </ActionButton>
                  }
                />
              </Panel>
              <Panel title="Période">
                <SegmentedLinks
                  label="Période"
                  items={[
                    {
                      href: "#aujourdhui",
                      label: "Aujourd'hui",
                      active: false,
                    },
                    { href: "#7j", label: "7 jours", active: true },
                    { href: "#30j", label: "30 jours", active: false },
                    { href: "#tout", label: "Tout", active: false },
                  ]}
                />
                <div className="mt-4 flex flex-wrap gap-2">
                  <StatusChip status="success" />
                  <StatusChip status="pending" />
                  <StatusChip status="failed" />
                  <StatusChip status="refunded" />
                  <StatusChip status="info" label="Nouveau" />
                </div>
              </Panel>
            </div>
          </SplitGrid>

          <Panel title="Tableau (compatibilité des pages existantes)">
            <ResponsiveTable
              rows={[
                { id: "1", client: "Awa Traoré", montant: "4 000 FCFA" },
                { id: "2", client: "Ibrahim Ouédraogo", montant: "5 000 FCFA" },
              ]}
              rowKey={(row) => row.id}
              columns={[
                { header: "Client", cell: (row) => row.client },
                {
                  header: "Montant",
                  right: true,
                  cell: (row) => row.montant,
                },
              ]}
            />
          </Panel>

          <Panel title="Groupe vide">
            <EmptyState
              compact
              icon={<IconGroupe />}
              title="Aucun client"
              description="Les clients apparaissent après leur première commande."
            />
          </Panel>
        </div>
      </div>
    </main>
  );
}
