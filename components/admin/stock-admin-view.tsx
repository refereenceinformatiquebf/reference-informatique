import {
  AdminHeader,
  EmptyState,
  FilterBar,
  FilterField,
  Panel,
  ResponsiveTable,
  StatusBadge,
  fieldClass,
  type Column,
} from "@/components/admin/ui";
import { AdminAction } from "@/components/admin/admin-action";
import { RevealValue } from "@/components/admin/reveal-value";
import { StockImportForm } from "@/components/admin/stock-import-form";
import { StockCountsTiles } from "@/components/stock/stock-counts";
import { IconCle } from "@/components/icons";
import type { ActionResult } from "@/lib/admin/action";
import type { ImportState } from "@/lib/actions/admin/stock";
import { formatShortDateTime } from "@/lib/format";
import {
  KIND_LABELS,
  STATUS_LABELS,
  STOCK_KINDS,
  lowStockKinds,
  maskValue,
  type StockCounts,
  type StockStatus,
} from "@/lib/stock/rules";
import type { ItemFilters, StockItemView } from "@/lib/stock/server";

type ServerAction = (
  state: ActionResult,
  formData: FormData,
) => Promise<ActionResult>;

const STATUS_VARIANT: Record<StockStatus, "success" | "neutral" | "danger"> = {
  DISPONIBLE: "success",
  ENVOYE: "neutral",
  RETIRE: "danger",
};

/**
 * Stock « Licences et codes » vu par le propriétaire : décompte par type, import, liste filtrable
 * avec valeurs masquées, remise en stock et retrait. Affichage seul : la page charge les données et
 * fournit les actions.
 */
export function StockAdminView({
  counts,
  items,
  assistants,
  filters,
  importAction,
  restockAction,
  withdrawAction,
  now = new Date(),
}: {
  counts: StockCounts;
  items: StockItemView[];
  assistants: { id: string; label: string }[];
  filters: ItemFilters;
  importAction: (
    state: ImportState,
    formData: FormData,
  ) => Promise<ImportState>;
  restockAction: ServerAction;
  withdrawAction: ServerAction;
  now?: Date;
}) {
  const low = lowStockKinds(counts);
  const filtered = Boolean(
    filters.kind || filters.status || filters.assistantId || filters.q,
  );

  const columns: Column<StockItemView>[] = [
    { header: "Type", cell: (item) => KIND_LABELS[item.kind].short },
    {
      header: "Valeur",
      cell: (item) => (
        <RevealValue
          masked={maskValue(item.kind, item.value)}
          value={item.value}
        />
      ),
    },
    { header: "Lot", hideOnMobile: true, cell: (item) => item.lot ?? "—" },
    {
      header: "État",
      cell: (item) => (
        <StatusBadge
          label={STATUS_LABELS[item.status]}
          variant={STATUS_VARIANT[item.status]}
        />
      ),
    },
    {
      header: "Remise à",
      cell: (item) =>
        item.status === "ENVOYE" ? (
          <span className="break-words">
            {item.clientName ?? (
              <span className="text-ink-faint">Client non précisé</span>
            )}
            {item.clientPhone ? (
              <span className="text-ink-faint"> · {item.clientPhone}</span>
            ) : null}
            <span className="text-ink-faint block text-xs">
              par {item.sentByLabel ?? "—"} ·{" "}
              {item.sentAt ? formatShortDateTime(item.sentAt, now) : ""}
            </span>
          </span>
        ) : item.status === "RETIRE" ? (
          <span className="text-ink-soft text-xs break-words">
            {item.withdrawReason}
          </span>
        ) : (
          "—"
        ),
    },
    {
      header: "",
      right: true,
      cell: (item) => (
        <span className="inline-flex flex-wrap justify-end gap-1.5">
          {item.status !== "DISPONIBLE" ? (
            <AdminAction
              action={restockAction}
              hidden={{ itemId: item.id }}
              label="Remettre en stock"
              variant="ghost"
              size="sm"
              confirm={{
                title: "Remettre cette valeur en stock ?",
                description:
                  "Elle redevient disponible et pourra être attribuée à un autre client. À faire seulement si elle n'a jamais été transmise ou utilisée.",
                confirmLabel: "Remettre en stock",
                reasonLabel: "Motif (journalisé)",
                reasonRequired: true,
              }}
            />
          ) : null}
          {item.status !== "RETIRE" ? (
            <AdminAction
              action={withdrawAction}
              hidden={{ itemId: item.id }}
              label="Retirer"
              variant="ghost"
              size="sm"
              confirm={{
                title: "Retirer cette valeur du stock ?",
                description:
                  "Elle ne sera plus jamais proposée (valeur défectueuse, refusée par le site…).",
                confirmLabel: "Retirer",
                reasonLabel: "Motif (journalisé)",
                reasonRequired: true,
              }}
            />
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <>
      <AdminHeader
        title="Licences et codes"
        subtitle="Le stock que vos assistants distribuent à leurs clients : codes d'activation à 4 chiffres, licences en ligne et hors ligne."
      />

      {low.length > 0 ? (
        <p
          role="alert"
          className="border-warning bg-warning-bg text-warning-text mb-5 rounded-lg border px-4 py-3 text-sm"
        >
          Stock à renouveler :{" "}
          {low
            .map(
              (entry) =>
                `${KIND_LABELS[entry.kind].short} (${entry.empty ? "épuisé" : `${entry.available} restant${entry.available > 1 ? "s" : ""}`})`,
            )
            .join(" · ")}
          .
        </p>
      ) : null}

      <div className="mb-6">
        <StockCountsTiles counts={counts} />
      </div>

      <div id="ajouter" className="scroll-mt-24">
        <Panel
          title="Ajouter des licences"
          subtitle="Collez les valeurs d'un lot : codes et licences peuvent être mélangés. Vos assistants les distribuent dans l'ordre où vous les ajoutez."
          className="mb-6"
        >
          <StockImportForm action={importAction} />
        </Panel>
      </div>

      <FilterBar
        action="/admin/licences-assistant"
        resetHref="/admin/licences-assistant"
      >
        <FilterField label="Rechercher" className="min-w-0 flex-1 basis-48">
          <input
            type="search"
            name="q"
            defaultValue={filters.q ?? ""}
            placeholder="Client, valeur, lot…"
            className={fieldClass}
          />
        </FilterField>
        <FilterField label="Type">
          <select
            name="kind"
            defaultValue={filters.kind ?? ""}
            className={fieldClass}
          >
            <option value="">Tous</option>
            {STOCK_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {KIND_LABELS[kind].short}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label="État">
          <select
            name="status"
            defaultValue={filters.status ?? ""}
            className={fieldClass}
          >
            <option value="">Tous</option>
            {(Object.keys(STATUS_LABELS) as StockStatus[]).map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Assistant">
          <select
            name="assistant"
            defaultValue={filters.assistantId ?? ""}
            className={fieldClass}
          >
            <option value="">Tous</option>
            {assistants.map((assistant) => (
              <option key={assistant.id} value={assistant.id}>
                {assistant.label}
              </option>
            ))}
          </select>
        </FilterField>
      </FilterBar>

      {items.length === 0 ? (
        <div className="border-line bg-paper rounded-2xl border">
          <EmptyState
            icon={<IconCle />}
            title={
              filtered ? "Aucune valeur ne correspond" : "Le stock est vide"
            }
            description={
              filtered
                ? "Essayez d'autres filtres."
                : "Collez un lot ci-dessus pour commencer."
            }
          />
        </div>
      ) : (
        <Panel
          title={`${items.length} valeur${items.length > 1 ? "s" : ""}`}
          subtitle={
            items.length >= 1000
              ? "Les 1 000 plus récentes : affinez avec les filtres."
              : undefined
          }
        >
          <ResponsiveTable
            columns={columns}
            rows={items}
            rowKey={(item) => item.id}
          />
        </Panel>
      )}
    </>
  );
}
