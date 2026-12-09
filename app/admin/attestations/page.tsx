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
  paramText,
  ADMIN_PAGE_SIZE,
} from "@/components/admin/ui";
import { AttestationsTable } from "@/components/admin/attestations-table";
import { IconGroupe, IconPlus } from "@/components/icons";
import { listAttestations } from "@/lib/attestations/server";

export const metadata: Metadata = { title: "Attestations" };
export const dynamic = "force-dynamic";

export default async function AdminAttestationsPage({
  searchParams,
}: PageProps<"/admin/attestations">) {
  const params = await searchParams;
  const q = paramText(params.q)?.slice(0, 100);
  const rawStatus = paramText(params.statut);
  const status =
    rawStatus === "VALIDE" || rawStatus === "REVOQUE" ? rawStatus : undefined;
  const page = pageParam(params.page);
  const { rows, total } = await listAttestations(
    { q, status },
    page,
    ADMIN_PAGE_SIZE,
  );

  const hrefWith = (next: { statut?: string }) => {
    const query = new URLSearchParams();
    if (q) query.set("q", q);
    if (next.statut) query.set("statut", next.statut);
    const text = query.toString();
    return text ? `/admin/attestations?${text}` : "/admin/attestations";
  };

  return (
    <>
      <AdminHeader
        title="Attestations"
        subtitle={`${total} attestation${total > 1 ? "s" : ""} de participation${q || status ? " correspondant aux filtres" : ""}.`}
        actions={
          <>
            <ActionButton
              href="/admin/attestations/lot"
              variant="secondary"
              icon={<IconGroupe />}
            >
              En lot
            </ActionButton>
            <ActionButton
              href="/admin/attestations/nouvelle"
              variant="primary"
              icon={<IconPlus />}
            >
              Nouvelle attestation
            </ActionButton>
          </>
        }
      />

      <div className="mb-4">
        <SegmentedLinks
          label="Statut"
          items={[
            { href: hrefWith({}), label: "Toutes", active: !status },
            {
              href: hrefWith({ statut: "VALIDE" }),
              label: "Valides",
              active: status === "VALIDE",
            },
            {
              href: hrefWith({ statut: "REVOQUE" }),
              label: "Révoquées",
              active: status === "REVOQUE",
            },
          ]}
        />
      </div>

      <FilterBar action="/admin/attestations" resetHref="/admin/attestations">
        <FilterField label="Recherche" className="min-w-56 flex-1">
          <input
            name="q"
            defaultValue={q}
            placeholder="Nom, e-mail, formation, code…"
            className={fieldClass}
          />
        </FilterField>
        <input type="hidden" name="statut" value={status ?? ""} />
      </FilterBar>

      <AttestationsTable rows={rows} />
      <Pager
        page={page}
        pageCount={pageCountFor(total)}
        total={total}
        basePath="/admin/attestations"
        params={{ q, statut: status }}
      />
    </>
  );
}
