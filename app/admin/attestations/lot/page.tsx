import type { Metadata } from "next";
import {
  ActionButton,
  AdminHeader,
  FilterBar,
  FilterField,
  Panel,
  fieldClass,
  paramText,
} from "@/components/admin/ui";
import { prisma } from "@/lib/prisma/client";
import { getAllProducts } from "@/lib/catalog/live";
import { attestationOptions } from "@/lib/attestations/defaults";
import { todayIsoDay } from "@/lib/attestations/dates";
import { listBatchBuyers } from "@/lib/attestations/server";
import { formatDate } from "@/lib/format";
import { BatchForm } from "./batch-form";

export const metadata: Metadata = { title: "Attestations en lot" };
export const dynamic = "force-dynamic";

export default async function BatchAttestationsPage({
  searchParams,
}: PageProps<"/admin/attestations/lot">) {
  const params = await searchParams;
  const slug = paramText(params.produit);
  const options = attestationOptions(await getAllProducts());
  const chosen = slug ? options.find((option) => option.slug === slug) : null;
  const row = chosen
    ? await prisma.product.findUnique({
        where: { slug: chosen.slug },
        select: { id: true },
      })
    : null;
  const buyers = row ? await listBatchBuyers(row.id) : [];

  return (
    <>
      <AdminHeader
        back={{ href: "/admin/attestations", label: "Attestations" }}
        title="Attestations en lot"
        subtitle="Délivrer d'un coup l'attestation de toute une promotion : les acheteurs payés d'une formation, sans jamais de doublon."
      />

      <FilterBar action="/admin/attestations/lot">
        <FilterField label="Formation" className="min-w-72 flex-1">
          <select
            name="produit"
            defaultValue={chosen?.slug ?? ""}
            className={fieldClass}
          >
            <option value="">Choisir une formation…</option>
            {options.map((option) => (
              <option key={option.slug} value={option.slug}>
                {option.formation}
              </option>
            ))}
          </select>
        </FilterField>
      </FilterBar>

      {chosen && row ? (
        <Panel
          title={chosen.formation}
          subtitle="Acheteurs ayant payé cette formation."
          className="max-w-3xl"
        >
          <BatchForm
            key={chosen.slug}
            productId={row.id}
            formation={chosen.formation}
            topics={chosen.topics}
            today={todayIsoDay()}
            buyers={buyers.map((buyer) => ({
              profileId: buyer.profileId,
              name: buyer.name,
              email: buyer.email,
              paidOn: buyer.paidAt ? formatDate(buyer.paidAt) : null,
              alreadyIssued: buyer.alreadyIssued,
            }))}
          />
        </Panel>
      ) : chosen ? (
        <Panel className="max-w-3xl">
          <p className="text-ink-soft text-sm">
            Cette formation n&apos;a encore aucune vente : rien à délivrer.
          </p>
          <div className="mt-3">
            <ActionButton href="/admin/attestations" variant="secondary">
              Retour aux attestations
            </ActionButton>
          </div>
        </Panel>
      ) : null}
    </>
  );
}
