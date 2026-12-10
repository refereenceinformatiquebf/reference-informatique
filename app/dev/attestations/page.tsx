import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminHeader, Panel, SegmentedLinks } from "@/components/admin/ui";
import { AttestationsTable } from "@/components/admin/attestations-table";
import { AttestationForm } from "@/app/admin/attestations/nouvelle/attestation-form";
import { BatchForm } from "@/app/admin/attestations/lot/batch-form";
import { buildAdminAlerts, buildAdminNav } from "@/lib/admin/nav";
import { attestationOptions } from "@/lib/attestations/defaults";

/**
 * Fixtures de l'administration des attestations : fausses données, sans connexion.
 * Exclue de la production.
 *
 *   /dev/attestations                liste
 *   /dev/attestations?vue=vide       liste vide
 *   /dev/attestations?vue=nouvelle   formulaire de création
 *   /dev/attestations?vue=modifier   correction d'une attestation existante
 *   /dev/attestations?vue=lot        création en lot
 */
async function noopSignOut() {
  "use server";
}

const ROWS = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    code: "RI-2026-K7M3QX",
    fullName: "Awa Ouédraogo",
    email: "awa.ouedraogo@exemple.com",
    formation: "Excel de A à Z",
    startDate: "2026-09-01",
    endDate: "2026-09-30",
    issuedOn: "2026-10-02",
    status: "VALIDE" as const,
    sentAt: "2026-10-02T09:30:00Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    code: "RI-2026-P4N8TD",
    fullName: "Aminata Fatoumata Rasmata Ouédraogo-Sawadogo",
    email:
      "une-adresse-tres-longue-pour-tester-le-retour-a-la-ligne@exemple-de-domaine.com",
    formation:
      "Pack de Formations Complètes : Excel, Word, PowerPoint, Access et IA",
    startDate: "2026-07-15",
    endDate: "2026-08-15",
    issuedOn: "2026-08-20",
    status: "VALIDE" as const,
    sentAt: null,
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    code: "RI-2026-R2W6VB",
    fullName: "Mamadou Traoré",
    email: null,
    formation: "Intelligence artificielle pour le travail",
    startDate: "2026-09-20",
    endDate: "2026-09-20",
    issuedOn: "2026-09-21",
    status: "REVOQUE" as const,
    sentAt: null,
  },
];

const PRODUCTS = attestationOptions([
  {
    slug: "excel",
    name: "Excel de A à Z",
    kind: "formation",
    contents: [
      { title: "Formules et fonctions" },
      { title: "Tableaux croisés dynamiques" },
      { title: "Graphiques" },
    ],
  },
  { slug: "word", name: "Word professionnel", kind: "formation" },
  { slug: "ia", name: "Intelligence artificielle", kind: "formation" },
  { slug: "livre", name: "Un livre numérique", kind: "ebook" },
]);

const BUYERS = [
  {
    profileId: "10000000-0000-4000-8000-000000000001",
    name: "Awa Ouédraogo",
    email: "awa@exemple.com",
    paidOn: "2 septembre 2026",
    alreadyIssued: false,
  },
  {
    profileId: "10000000-0000-4000-8000-000000000002",
    name: "Mamadou Traoré",
    email: null,
    paidOn: "3 septembre 2026",
    alreadyIssued: false,
  },
  {
    profileId: "10000000-0000-4000-8000-000000000003",
    name: "Fatoumata Compaoré",
    email: "fatou@exemple.com",
    paidOn: "5 septembre 2026",
    alreadyIssued: true,
  },
];

export default async function AttestationsFixturePage({
  searchParams,
}: PageProps<"/dev/attestations">) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;
  const view = Array.isArray(params.vue) ? params.vue[0] : params.vue;
  const counts = {
    quotes: 2,
    messages: 1,
    deliveries: 0,
    toPrepare: 0,
    enRoute: 0,
    whatsapp: 0,
  };

  return (
    <AdminShell
      groups={buildAdminNav(counts)}
      alerts={buildAdminAlerts(counts)}
      mode="live"
      activePath="/admin/attestations"
      admin={{ name: "Aïssata Ouédraogo", email: "aissata@exemple.com" }}
      signOutAction={noopSignOut}
    >
      {view === "nouvelle" ? (
        <>
          <AdminHeader
            back={{ href: "/dev/attestations", label: "Attestations" }}
            title="Nouvelle attestation"
            subtitle="Fixture — fausses données"
          />
          <Panel className="max-w-3xl">
            <AttestationForm products={PRODUCTS} today="2026-12-09" />
          </Panel>
        </>
      ) : view === "modifier" ? (
        <>
          <AdminHeader
            back={{ href: "/dev/attestations", label: ROWS[0].fullName }}
            title="Modifier l'attestation"
            subtitle="Fixture — fausses données"
          />
          <Panel className="max-w-3xl">
            <AttestationForm
              products={PRODUCTS}
              today="2026-12-09"
              edit={{
                id: ROWS[0].id,
                productSlug: "excel",
                fullName: ROWS[0].fullName,
                email: ROWS[0].email ?? "",
                formation: ROWS[0].formation,
                duration: "20 heures",
                topics: "Formules et fonctions\nGraphiques",
                startDate: ROWS[0].startDate,
                endDate: ROWS[0].endDate,
                issuedOn: ROWS[0].issuedOn,
              }}
            />
          </Panel>
        </>
      ) : view === "lot" ? (
        <>
          <AdminHeader
            back={{ href: "/dev/attestations", label: "Attestations" }}
            title="Attestations en lot"
            subtitle="Fixture — fausses données"
          />
          <Panel
            title="Excel de A à Z"
            subtitle="Acheteurs ayant payé cette formation."
            className="max-w-3xl"
          >
            <BatchForm
              productId="20000000-0000-4000-8000-000000000001"
              formation="Excel de A à Z"
              topics={PRODUCTS[0].topics}
              today="2026-12-09"
              buyers={BUYERS}
            />
          </Panel>
        </>
      ) : (
        <>
          <AdminHeader
            title="Attestations"
            subtitle="Fixture — fausses données"
          />
          <div className="mb-4">
            <SegmentedLinks
              label="Statut"
              items={[
                { href: "/dev/attestations", label: "Toutes", active: true },
                {
                  href: "/dev/attestations?statut=VALIDE",
                  label: "Valides",
                  active: false,
                },
                {
                  href: "/dev/attestations?statut=REVOQUE",
                  label: "Révoquées",
                  active: false,
                },
              ]}
            />
          </div>
          <AttestationsTable rows={view === "vide" ? [] : ROWS} />
        </>
      )}
    </AdminShell>
  );
}
