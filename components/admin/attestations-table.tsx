import {
  ResponsiveTable,
  RowLink,
  StatusBadge,
  type Column,
} from "@/components/admin/ui";
import { formatCalendarDate, formatPeriod } from "@/lib/attestations/dates";
import { formatShortDateTime } from "@/lib/format";

export type AttestationRow = {
  id: string;
  code: string;
  fullName: string;
  email: string | null;
  formation: string;
  startDate: Date | string;
  endDate: Date | string;
  issuedOn: Date | string;
  status: "VALIDE" | "REVOQUE";
  sentAt: Date | string | null;
};

const columns: Column<AttestationRow>[] = [
  {
    header: "Bénéficiaire",
    cell: (row) => (
      <div className="min-w-0">
        <RowLink href={`/admin/attestations/${row.id}`}>{row.fullName}</RowLink>
        {row.email ? (
          <p className="text-ink-faint text-xs break-all">{row.email}</p>
        ) : null}
      </div>
    ),
  },
  { header: "Formation", cell: (row) => row.formation },
  {
    header: "Période",
    cell: (row) => formatPeriod(row.startDate, row.endDate),
    hideOnMobile: true,
  },
  {
    header: "Délivrée le",
    cell: (row) => formatCalendarDate(row.issuedOn),
  },
  {
    header: "Code",
    cell: (row) => <span className="tabular">{row.code}</span>,
  },
  {
    header: "Statut",
    cell: (row) => (
      <div className="flex flex-col items-start gap-1">
        <StatusBadge
          label={row.status === "VALIDE" ? "Valide" : "Révoquée"}
          variant={row.status === "VALIDE" ? "success" : "danger"}
        />
        {row.sentAt ? (
          <span className="text-ink-faint text-xs">
            Envoyée {formatShortDateTime(row.sentAt)}
          </span>
        ) : null}
      </div>
    ),
  },
];

/** Tableau des attestations (page d'administration et fixtures). */
export function AttestationsTable({ rows }: { rows: AttestationRow[] }) {
  return (
    <ResponsiveTable
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      empty="Aucune attestation pour l'instant."
    />
  );
}
