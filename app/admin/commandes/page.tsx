import type { Metadata } from "next";
import {
  ActionButton,
  AdminHeader,
  FilterBar,
  FilterField,
  Pager,
  SegmentedLinks,
  fieldClass,
  pageCountFor,
  pageParam,
} from "@/components/admin/ui";
import { OrderLines } from "@/components/admin/order-lines";
import { toOrderLines } from "@/lib/admin/order-lines";
import { listOrders, parseOrderFilters } from "@/lib/admin/orders-query";
import { getAllProducts } from "@/lib/catalog/live";
import { ORDER_STATUS_LABELS } from "@/lib/status-labels";
import { IconPlus, IconTelecharger } from "@/components/icons";

export const metadata: Metadata = { title: "Commandes" };
export const dynamic = "force-dynamic";

/** Raccourcis de période : « du » = jour d'aujourd'hui, d'il y a 7 ou 30 jours. */
function periodPresets() {
  const dayAgo = (days: number) =>
    new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  return [
    { label: "Toutes dates", du: undefined },
    { label: "Aujourd'hui", du: dayAgo(0) },
    { label: "7 jours", du: dayAgo(7) },
    { label: "30 jours", du: dayAgo(30) },
  ];
}

export default async function AdminOrdersPage({
  searchParams,
}: PageProps<"/admin/commandes">) {
  const params = await searchParams;
  const filters = parseOrderFilters(params);
  const page = pageParam(params.page);
  const [{ rows, total }, products] = await Promise.all([
    listOrders(filters, page),
    getAllProducts(),
  ]);

  const lines = await toOrderLines(rows);

  // Liens de filtrage rapide : on garde les autres filtres, on repart de la page 1.
  const hrefWith = (overrides: Partial<typeof filters>) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...filters, ...overrides })) {
      if (value) query.set(key, value);
    }
    const text = query.toString();
    return text ? `/admin/commandes?${text}` : "/admin/commandes";
  };
  const periods = periodPresets();

  const exportQuery = new URLSearchParams(
    Object.entries(filters).filter(([, value]) => value) as [string, string][],
  ).toString();

  return (
    <>
      <AdminHeader
        title="Commandes"
        subtitle={`${total} commande${total > 1 ? "s" : ""}${Object.values(filters).some(Boolean) ? " correspondant aux filtres" : ""}.`}
        actions={
          <>
            <ActionButton
              href={`/admin/export/commandes${exportQuery ? `?${exportQuery}` : ""}`}
              download
              variant="secondary"
              icon={<IconTelecharger />}
            >
              Exporter en CSV
            </ActionButton>
            <ActionButton
              href="/admin/commandes/nouvelle"
              variant="primary"
              icon={<IconPlus />}
            >
              Créer une commande
            </ActionButton>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <SegmentedLinks
          label="Statut de la commande"
          items={[
            {
              href: hrefWith({ statut: undefined }),
              label: "Toutes",
              active: !filters.statut,
            },
            ...Object.entries(ORDER_STATUS_LABELS).map(([value, status]) => ({
              href: hrefWith({ statut: value }),
              label: status.label,
              active: filters.statut === value,
            })),
          ]}
        />
        <SegmentedLinks
          label="Période"
          items={periods.map((period) => ({
            href: hrefWith({ du: period.du, au: undefined }),
            label: period.label,
            active: !filters.au && filters.du === period.du,
          }))}
        />
      </div>

      <FilterBar action="/admin/commandes" resetHref="/admin/commandes">
        <FilterField label="Recherche" className="min-w-56 flex-1">
          <input
            name="q"
            defaultValue={filters.q}
            placeholder="Nom, email, téléphone, référence…"
            className={fieldClass}
          />
        </FilterField>
        <FilterField label="Statut">
          <select
            name="statut"
            defaultValue={filters.statut ?? ""}
            className={fieldClass}
          >
            <option value="">Tous</option>
            {Object.entries(ORDER_STATUS_LABELS).map(([value, status]) => (
              <option key={value} value={value}>
                {status.label}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Canal">
          <select
            name="canal"
            defaultValue={filters.canal ?? ""}
            className={fieldClass}
          >
            <option value="">Tous</option>
            <option value="BOUTIQUE">Paiement en ligne</option>
            <option value="WHATSAPP">WhatsApp</option>
          </select>
        </FilterField>
        <FilterField label="Livraison">
          <select
            name="livraison"
            defaultValue={filters.livraison ?? ""}
            className={fieldClass}
          >
            <option value="">Toutes</option>
            <option value="A_PREPARER">À préparer</option>
            <option value="EN_LIVRAISON">En livraison</option>
            <option value="LIVREE">Livrée</option>
          </select>
        </FilterField>
        <FilterField label="Produit" className="min-w-48">
          <select
            name="produit"
            defaultValue={filters.produit ?? ""}
            className={fieldClass}
          >
            <option value="">Tous</option>
            {products.map((product) => (
              <option key={product.slug} value={product.slug}>
                {product.name}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Du">
          <input
            type="date"
            name="du"
            defaultValue={filters.du}
            className={fieldClass}
          />
        </FilterField>
        <FilterField label="Au">
          <input
            type="date"
            name="au"
            defaultValue={filters.au}
            className={fieldClass}
          />
        </FilterField>
      </FilterBar>

      <OrderLines
        rows={lines}
        empty="Aucune commande ne correspond à ces filtres."
      />

      <Pager
        page={page}
        pageCount={pageCountFor(total)}
        total={total}
        basePath="/admin/commandes"
        params={filters}
      />
    </>
  );
}
