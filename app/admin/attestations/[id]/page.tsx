import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ActionButton,
  AdminHeader,
  Facts,
  Panel,
  StatusBadge,
} from "@/components/admin/ui";
import { AdminAction } from "@/components/admin/admin-action";
import { IconLienExterne, IconTelecharger } from "@/components/icons";
import { formatCalendarDate, formatPeriod } from "@/lib/attestations/dates";
import { attestationVerificationUrl } from "@/lib/attestations/pdf";
import { getAttestationById } from "@/lib/attestations/server";
import {
  sendAttestationEmailAction,
  setAttestationStatusAction,
} from "@/lib/actions/admin/attestations";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Attestation" };
export const dynamic = "force-dynamic";

export default async function AttestationDetailPage({
  params,
}: PageProps<"/admin/attestations/[id]">) {
  const { id } = await params;
  const row = await getAttestationById(id);
  if (!row) notFound();

  const valid = row.status === "VALIDE";
  const publicUrl = attestationVerificationUrl(row.code);
  // `v` change à chaque correction : jamais l'ancien PDF resté en mémoire.
  const pdfUrl = `/api/attestations/${row.code}/pdf?v=${row.updatedAt.getTime()}`;

  return (
    <>
      <AdminHeader
        back={{ href: "/admin/attestations", label: "Attestations" }}
        title={row.fullName}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="tabular">{row.code}</span>
            <StatusBadge
              label={valid ? "Valide" : "Révoquée"}
              variant={valid ? "success" : "danger"}
            />
          </span>
        }
        actions={
          valid ? (
            <>
              <ActionButton
                href={`${pdfUrl}&download=1`}
                download
                variant="primary"
                icon={<IconTelecharger />}
              >
                Télécharger le PDF
              </ActionButton>
              <ActionButton
                href={`/admin/attestations/${row.id}/modifier`}
                variant="secondary"
              >
                Modifier
              </ActionButton>
              <ActionButton
                href={`/verification/${row.code}`}
                variant="secondary"
                icon={<IconLienExterne />}
              >
                Page publique
              </ActionButton>
            </>
          ) : null
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Aperçu du document">
            {valid ? (
              <iframe
                title={`Aperçu de l'attestation ${row.code}`}
                src={`${pdfUrl}#toolbar=0&navpanes=0`}
                className="border-line aspect-[1.414/1] w-full rounded-lg border"
              />
            ) : (
              <p className="text-ink-soft text-sm">
                Cette attestation est révoquée : le PDF n&apos;est plus servi et
                la page publique indique qu&apos;elle n&apos;est plus valable.
                {row.revokeReason ? ` Motif : ${row.revokeReason}.` : ""}
              </p>
            )}
          </Panel>

          <Panel title="Détails">
            <Facts
              items={[
                { label: "Bénéficiaire", value: row.fullName },
                { label: "E-mail", value: row.email ?? "—" },
                { label: "Formation", value: row.formation },
                {
                  label: "Période",
                  value: formatPeriod(row.startDate, row.endDate),
                },
                { label: "Durée", value: row.duration ?? "—" },
                {
                  label: "Délivrée le",
                  value: formatCalendarDate(row.issuedOn),
                },
                {
                  label: "Envoyée par e-mail",
                  value: row.sentAt ? formatDateTime(row.sentAt) : "Pas encore",
                },
                { label: "Délivrée par", value: row.createdBy ?? "—" },
                {
                  label: "Points abordés",
                  value:
                    row.topics.length > 0 ? (
                      <ul className="list-disc pl-4">
                        {row.topics.map((topic) => (
                          <li key={topic}>{topic}</li>
                        ))}
                      </ul>
                    ) : (
                      "—"
                    ),
                },
              ]}
            />
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Actions">
            <div className="flex flex-col items-start gap-3">
              {valid && row.email ? (
                <AdminAction
                  action={sendAttestationEmailAction}
                  hidden={{ attestationId: row.id }}
                  label={
                    row.sentAt ? "Renvoyer par e-mail" : "Envoyer par e-mail"
                  }
                  variant="primary"
                />
              ) : null}
              {valid && !row.email ? (
                <p className="text-ink-soft text-sm">
                  Pas d&apos;adresse e-mail : téléchargez le PDF pour le
                  remettre (WhatsApp, impression).
                </p>
              ) : null}
              {valid ? (
                <AdminAction
                  action={setAttestationStatusAction}
                  hidden={{ attestationId: row.id, status: "REVOQUE" }}
                  label="Révoquer"
                  variant="danger"
                  confirm={{
                    title: "Révoquer cette attestation ?",
                    description:
                      "La page publique indiquera qu'elle n'est plus valable et le PDF ne sera plus servi. Vous pourrez la rétablir.",
                    confirmLabel: "Révoquer",
                    reasonLabel: "Motif (conservé dans le journal)",
                    reasonRequired: true,
                  }}
                />
              ) : (
                <AdminAction
                  action={setAttestationStatusAction}
                  hidden={{ attestationId: row.id, status: "VALIDE" }}
                  label="Rétablir"
                  variant="outline"
                />
              )}
            </div>
          </Panel>

          <Panel
            title="Lien de vérification"
            subtitle="Celui du QR code imprimé sur le document."
          >
            <input
              readOnly
              value={publicUrl}
              aria-label="Lien de vérification"
              className="border-line-strong bg-paper-raised text-ink min-h-11 w-full rounded-md border px-3 text-sm"
            />
          </Panel>
        </div>
      </div>
    </>
  );
}
