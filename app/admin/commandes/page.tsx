import type { Metadata } from "next";
import Link from "next/link";
import {
  AdminHeader,
  FilterBar,
  FilterField,
  Pager,
  fieldClass,
  pageCountFor,
  pageParam,
} from "@/components/admin/ui";
import { OrderLines } from "@/components/admin/order-lines";
import { Button } from "@/components/ui/button";
import { toOrderLines } from "@/lib/admin/order-lines";
import { listOrders, parseOrderFilters } from "@/lib/admin/orders-query";
import { getAllProducts } from "@/lib/catalog/live";
import { ORDER_STATUS_LABELS } from "@/lib/status-labels";

export const metadata: Metadata = { title: "Commandes" };
export const dynamic = "force-dynamic";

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
            <Button asChild variant="outline" size="sm">
              <a
                href={`/admin/export/commandes${exportQuery ? `?${exportQuery}` : ""}`}
              >
                Exporter en CSV
              </a>
            </Button>
            <Button asChild size="sm">
              <Link href="/admin/commandes/nouvelle">Créer une commande</Link>
            </Button>
          </>
        }
      />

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
