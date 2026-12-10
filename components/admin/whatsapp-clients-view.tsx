import {
  ActionButton,
  AdminHeader,
  EmptyState,
  FilterBar,
  FilterField,
  Money,
  Pager,
  Panel,
  StatTile,
  fieldClass,
  pageCountFor,
} from "@/components/admin/ui";
import { ClientCard } from "@/components/whatsapp-clients/client-card";
import { EmailSwitchPanel } from "@/components/whatsapp-clients/email-switch";
import { IconGroupe, IconPlus, IconTelecharger } from "@/components/icons";
import type { ActionResult } from "@/lib/admin/action";
import { formatPrice } from "@/lib/format";
import {
  PERIOD_CHOICES,
  summarizeClients,
  type ClientFilters,
  type ClientView,
} from "@/lib/whatsapp-clients/rules";

export const WHATSAPP_CLIENTS_PAGE_SIZE = 24;

/** Une ligne par assistant : fiches, montant déclaré, e-mails et reçus. */
function byAuthor(clients: readonly ClientView[]) {
  const groups = new Map<string, { label: string; clients: ClientView[] }>();
  for (const client of clients) {
    const key = client.createdById ?? `label:${client.createdByLabel ?? ""}`;
    const group = groups.get(key) ?? {
      label: client.createdByLabel ?? "Auteur inconnu",
      clients: [],
    };
    group.clients.push(client);
    groups.set(key, group);
  }
  return Array.from(groups.values())
    .map((group) => ({
      label: group.label,
      summary: summarizeClients(group.clients),
    }))
    .sort((a, b) => b.summary.active - a.summary.active);
}

/** Paramètres d'adresse qui reproduisent les filtres (liens de page et export CSV). */
export function filterQuery(
  filters: ClientFilters,
  extra: Record<string, string | undefined> = {},
): Record<string, string> {
  const merged: Record<string, string | undefined> = {
    q: filters.q,
    assistant: filters.assistantId,
    service: filters.service,
    jours: filters.days ? String(filters.days) : undefined,
    etat:
      filters.state === "archived"
        ? "archivees"
        : filters.state === "all"
          ? "toutes"
          : undefined,
    ...extra,
  };
  return Object.fromEntries(
    Object.entries(merged).filter((entry): entry is [string, string] =>
      Boolean(entry[1]),
    ),
  );
}

/**
 * La base « Clients WhatsApp » vue par le propriétaire. Affichage seul : la page charge les fiches
 * de TOUS les assistants, ce composant ne fait que les montrer.
 */
export function AdminWhatsappClientsView({
  clients,
  authors,
  services,
  filters,
  page,
  emailsEnabled,
  switchAction,
  confirmation,
  receipt,
  now,
}: {
  /** Fiches correspondant aux filtres (toutes les pages). */
  clients: ClientView[];
  authors: { id: string | null; label: string; count: number }[];
  services: [string, number][];
  filters: ClientFilters;
  page: number;
  emailsEnabled: boolean;
  switchAction: (
    state: ActionResult,
    formData: FormData,
  ) => Promise<ActionResult>;
  confirmation: { subject: string; html: string };
  receipt: { subject: string; html: string };
  now: Date;
}) {
  const summary = summarizeClients(clients);
  const pageCount = pageCountFor(clients.length, WHATSAPP_CLIENTS_PAGE_SIZE);
  const visible = clients.slice(
    (page - 1) * WHATSAPP_CLIENTS_PAGE_SIZE,
    page * WHATSAPP_CLIENTS_PAGE_SIZE,
  );
  const query = new URLSearchParams(filterQuery(filters)).toString();
  const filtered = Boolean(
    filters.q ||
    filters.assistantId ||
    filters.service ||
    filters.days ||
    filters.state !== "active",
  );

  return (
    <>
      <AdminHeader
        title="Clients WhatsApp"
        subtitle="Tous les clients que vos assistants guident sur WhatsApp : qui les a enregistrés, quand, combien, quels e-mails et reçus sont partis."
        actions={
          <>
            <ActionButton
              href={`/admin/export/clients-whatsapp${query ? `?${query}` : ""}`}
              variant="secondary"
              icon={<IconTelecharger />}
              plain
            >
              Exporter en CSV
            </ActionButton>
            <ActionButton
              href="/admin/clients-whatsapp/nouveau"
              variant="primary"
              icon={<IconPlus />}
            >
              Nouveau client
            </ActionButton>
          </>
        }
      />

      <div className="mb-6">
        <EmailSwitchPanel
          enabled={emailsEnabled}
          action={switchAction}
          confirmation={confirmation}
          receipt={receipt}
        />
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={filtered ? "Clients (filtre)" : "Clients"}
          value={summary.active}
          icon={<IconGroupe size={18} />}
          hint={
            summary.archived > 0
              ? `${summary.archived} archivée${summary.archived > 1 ? "s" : ""}`
              : undefined
          }
        />
        <StatTile
          label="Aujourd'hui"
          value={summary.today}
          hint={`${summary.last7Days} sur 7 jours`}
        />
        <StatTile
          label="Montant déclaré"
          value={<Money amount={summary.declaredAmount} />}
        />
        <StatTile
          label="E-mails et reçus"
          value={`${summary.emailsSent} · ${summary.receipts}`}
          hint="e-mails envoyés · reçus établis"
        />
      </div>

      {clients.length > 0 && authors.length > 0 ? (
        <Panel
          title="Par assistant"
          subtitle="Sur les fiches affichées."
          className="mb-6"
        >
          <ul className="divide-line divide-y">
            {byAuthor(clients).map((row) => (
              <li
                key={row.label}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm first:pt-0 last:pb-0"
              >
                <span className="text-ink min-w-0 font-medium break-all">
                  {row.label}
                </span>
                <span className="text-ink-soft tabular text-[0.8125rem]">
                  {row.summary.active} fiche{row.summary.active > 1 ? "s" : ""}{" "}
                  · {formatPrice(row.summary.declaredAmount)} ·{" "}
                  {row.summary.emailsSent} e-mail
                  {row.summary.emailsSent > 1 ? "s" : ""} ·{" "}
                  {row.summary.receipts} reçu
                  {row.summary.receipts > 1 ? "s" : ""}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <FilterBar
        action="/admin/clients-whatsapp"
        resetHref="/admin/clients-whatsapp"
      >
        <FilterField label="Rechercher" className="min-w-0 flex-1 basis-56">
          <input
            type="search"
            name="q"
            defaultValue={filters.q ?? ""}
            placeholder="Nom, téléphone, e-mail, service…"
            className={fieldClass}
          />
        </FilterField>
        <FilterField label="Assistant">
          <select
            name="assistant"
            defaultValue={filters.assistantId ?? ""}
            className={fieldClass}
          >
            <option value="">Tous</option>
            {authors
              .filter((author) => author.id)
              .map((author) => (
                <option key={author.id} value={author.id ?? ""}>
                  {author.label} ({author.count})
                </option>
              ))}
          </select>
        </FilterField>
        <FilterField label="Service">
          <select
            name="service"
            defaultValue={filters.service ?? ""}
            className={fieldClass}
          >
            <option value="">Tous</option>
            {services.map(([service, count]) => (
              <option key={service} value={service}>
                {service} ({count})
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Enregistrées" className="min-w-32">
          <select
            name="jours"
            defaultValue={filters.days ? String(filters.days) : ""}
            className={fieldClass}
          >
            <option value="">Toujours</option>
            {PERIOD_CHOICES.map((days) => (
              <option key={days} value={days}>
                {days} derniers jours
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label="État" className="min-w-32">
          <select
            name="etat"
            defaultValue={
              filters.state === "archived"
                ? "archivees"
                : filters.state === "all"
                  ? "toutes"
                  : ""
            }
            className={fieldClass}
          >
            <option value="">Actives</option>
            <option value="archivees">Archivées</option>
            <option value="toutes">Toutes</option>
          </select>
        </FilterField>
      </FilterBar>

      {visible.length === 0 ? (
        <div className="border-line bg-paper rounded-2xl border">
          <EmptyState
            icon={<IconGroupe />}
            title={
              filtered
                ? "Aucun client ne correspond"
                : "Aucun client enregistré pour le moment"
            }
            description={
              filtered
                ? "Essayez d'autres filtres."
                : "Les fiches enregistrées par vos assistants apparaîtront ici."
            }
          />
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {visible.map((client) => (
            <ClientCard
              key={client.id}
              client={client}
              detailHref={`/admin/clients-whatsapp/${client.id}`}
              emailsEnabled={emailsEnabled}
              showAuthor
              now={now}
            />
          ))}
        </ul>
      )}
      <Pager
        page={page}
        pageCount={pageCount}
        basePath="/admin/clients-whatsapp"
        params={filterQuery(filters)}
        total={clients.length}
      />
    </>
  );
}
