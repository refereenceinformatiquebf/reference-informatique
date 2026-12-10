import {
  ActionButton,
  AdminHeader,
  EmptyState,
  FilterBar,
  FilterField,
  Money,
  SegmentedLinks,
  StatTile,
  fieldClass,
} from "@/components/admin/ui";
import { ClientCard } from "@/components/whatsapp-clients/client-card";
import { IconGroupe, IconPlus } from "@/components/icons";
import type { ClientSummary, ClientView } from "@/lib/whatsapp-clients/rules";

/**
 * Liste « Mes clients WhatsApp » de l'assistant. Affichage seul (aucun accès à la base) : la page
 * charge uniquement SES fiches, ce composant ne fait que les montrer.
 */
export function AssistantClientsView({
  summary,
  shown,
  q,
  archived,
  emailsEnabled,
  now,
}: {
  summary: ClientSummary;
  shown: ClientView[];
  q?: string;
  archived: boolean;
  emailsEnabled: boolean;
  now: Date;
}) {
  return (
    <>
      <AdminHeader
        title="Mes clients WhatsApp"
        subtitle="Les clients que vous guidez sur WhatsApp : enregistrez-les, contactez-les, faites-leur un reçu."
        actions={
          <ActionButton
            href="/assistant/clients/nouveau"
            variant="primary"
            icon={<IconPlus />}
          >
            Nouveau client
          </ActionButton>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Clients"
          value={summary.active}
          icon={<IconGroupe size={18} />}
          hint={
            summary.archived > 0
              ? `${summary.archived} archivée${summary.archived > 1 ? "s" : ""}`
              : undefined
          }
        />
        <StatTile label="Aujourd'hui" value={summary.today} />
        <StatTile label="30 derniers jours" value={summary.last30Days} />
        <StatTile
          label="Montant déclaré"
          value={<Money amount={summary.declaredAmount} />}
        />
      </div>

      <div className="mb-4">
        <SegmentedLinks
          label="État des fiches"
          items={[
            {
              href: "/assistant/clients",
              label: "Mes clients",
              active: !archived,
            },
            {
              href: "/assistant/clients?etat=archivees",
              label: "Archivées",
              active: archived,
            },
          ]}
        />
      </div>

      <FilterBar
        action="/assistant/clients"
        resetHref={
          archived ? "/assistant/clients?etat=archivees" : "/assistant/clients"
        }
      >
        {archived ? (
          <input type="hidden" name="etat" value="archivees" />
        ) : null}
        <FilterField label="Rechercher" className="min-w-0 flex-1 basis-60">
          <input
            type="search"
            name="q"
            defaultValue={q ?? ""}
            placeholder="Nom, téléphone, e-mail, service…"
            className={fieldClass}
          />
        </FilterField>
      </FilterBar>

      {shown.length === 0 ? (
        <div className="border-line bg-paper rounded-2xl border">
          <EmptyState
            icon={<IconGroupe />}
            title={
              q
                ? "Aucun client ne correspond"
                : archived
                  ? "Aucune fiche archivée"
                  : "Aucun client enregistré pour le moment"
            }
            description={
              q
                ? "Essayez un autre nom, un numéro ou un service."
                : archived
                  ? "Les fiches que vous archivez apparaissent ici."
                  : "Enregistrez votre premier client avec « Nouveau client »."
            }
          />
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {shown.map((client) => (
            <ClientCard
              key={client.id}
              client={client}
              detailHref={`/assistant/clients/${client.id}`}
              emailsEnabled={emailsEnabled}
              now={now}
            />
          ))}
        </ul>
      )}
    </>
  );
}
