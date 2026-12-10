import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { AttestationForm } from "@/app/admin/attestations/nouvelle/attestation-form";
import { requireAdmin } from "@/lib/auth/dal";
import { getAllProducts } from "@/lib/catalog/live";
import { attestationOptions } from "@/lib/attestations/defaults";
import { toIsoDay, todayIsoDay } from "@/lib/attestations/dates";
import { getAttestationById } from "@/lib/attestations/server";
import { prisma } from "@/lib/prisma/client";

export const metadata: Metadata = { title: "Modifier l'attestation" };
export const dynamic = "force-dynamic";

export default async function EditAttestationPage({
  params,
}: PageProps<"/admin/attestations/[id]/modifier">) {
  await requireAdmin();
  const { id } = await params;
  const row = await getAttestationById(id);
  if (!row) notFound();
  // Une attestation révoquée se rétablit d'abord, depuis sa fiche.
  if (row.status !== "VALIDE") redirect(`/admin/attestations/${row.id}`);

  const products = attestationOptions(await getAllProducts());
  const product = row.productId
    ? await prisma.product.findUnique({
        where: { id: row.productId },
        select: { slug: true },
      })
    : null;

  return (
    <>
      <AdminHeader
        back={{ href: `/admin/attestations/${row.id}`, label: row.fullName }}
        title="Modifier l'attestation"
        subtitle={`${row.code} · Le code et le QR code ne changent pas : ceux déjà remis montreront la version corrigée.`}
      />
      <Panel className="max-w-3xl">
        <AttestationForm
          products={products}
          today={todayIsoDay()}
          edit={{
            id: row.id,
            productSlug: products.some((p) => p.slug === product?.slug)
              ? (product?.slug ?? "")
              : "",
            fullName: row.fullName,
            email: row.email ?? "",
            formation: row.formation,
            duration: row.duration ?? "",
            topics: row.topics.join("\n"),
            startDate: toIsoDay(row.startDate),
            endDate: toIsoDay(row.endDate),
            issuedOn: toIsoDay(row.issuedOn),
          }}
        />
      </Panel>
    </>
  );
}
