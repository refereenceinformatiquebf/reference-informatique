import type { Metadata } from "next";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { getAllProducts } from "@/lib/catalog/live";
import { attestationOptions } from "@/lib/attestations/defaults";
import { todayIsoDay } from "@/lib/attestations/dates";
import { AttestationForm } from "./attestation-form";

export const metadata: Metadata = { title: "Nouvelle attestation" };
export const dynamic = "force-dynamic";

export default async function NewAttestationPage() {
  const products = attestationOptions(await getAllProducts());
  return (
    <>
      <AdminHeader
        back={{ href: "/admin/attestations", label: "Attestations" }}
        title="Nouvelle attestation"
        subtitle="Attestation de participation à une formation, avec code de vérification et QR code. Pour toute une promotion à la fois, utilisez « En lot »."
      />
      <Panel className="max-w-3xl">
        <AttestationForm products={products} today={todayIsoDay()} />
      </Panel>
    </>
  );
}
