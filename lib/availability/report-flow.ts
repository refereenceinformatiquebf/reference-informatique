/**
 * Qui reçoit les commandes à relancer, et quels avis d'absence partent. Aucune base ni aucun envoi
 * ici : tout passe par `ports` (les vrais sont dans ./live.ts), ce qui permet de rejouer dans les
 * tests une absence entière, jour après jour.
 *
 * Règle : tant qu'au moins un assistant est disponible, le rapport va aux assistants disponibles ;
 * quand ils sont TOUS absents, il va au propriétaire, jusqu'au retour du premier.
 */
import type { AssistantOrderRow } from "@/lib/assistant/queries";
import { reportRecipients } from "@/lib/assistant/report-recipients";
import type { PendingOrderDigestRow } from "@/lib/email/templates/pending-orders-digest";
import { timeAgo } from "@/lib/format";
import {
  dayOf,
  dueNotice,
  splitByAvailability,
  type Absence,
  type Day,
} from "./rules";

export type Assistant = { id: string; name: string; email: string };
type Recipient = { email: string; name?: string };

export type FollowUpBatch = {
  /** Commandes vérifiées impayées et jamais relancées. */
  waiting: AssistantOrderRow[];
  /** Parmi elles, celles qu'aucun rapport n'a encore signalées. */
  fresh: AssistantOrderRow[];
  recovered: number;
  unverified: number;
};

export type NoticeKind =
  "declared" | "started" | "paused" | "cancelled" | "returned" | "ended";

export type OwnerNotice = {
  kind: NoticeKind;
  assistantName: string;
  absence: Absence;
  /** Commandes qui attendent une relance au moment de l'avis. */
  waiting: PendingOrderDigestRow[];
};

export type ReportPorts = {
  siteUrl: string;
  absences: (assistantIds: string[]) => Promise<Absence[]>;
  extraEmails: () => Promise<unknown>;
  batch: () => Promise<FollowUpBatch>;
  markReported: (orderIds: string[]) => Promise<void>;
  markNotified: (absenceId: string, moment: "start" | "end") => Promise<void>;
  sendToAssistants: (
    recipients: Recipient[],
    rows: PendingOrderDigestRow[],
  ) => Promise<void>;
  sendToOwner: (
    rows: PendingOrderDigestRow[],
    absent: { name: string; until: Day }[],
  ) => Promise<void>;
  sendOwnerNotice: (notice: OwnerNotice) => Promise<void>;
};

function digestRow(
  row: AssistantOrderRow,
  url: string,
  now: Date,
): PendingOrderDigestRow {
  return {
    reference: row.ref,
    clientName: row.clientName,
    clientPhone: row.phone,
    clientCountry: null,
    clientEmail: null,
    productName: row.productName,
    amount: row.amount,
    status: row.status === "ECHOUE" ? "ECHOUE" : "EN_ATTENTE",
    createdAgo: timeAgo(row.createdAt, now),
    whatsappUrl: row.whatsappUrl,
    adminUrl: url,
  };
}

/** Lignes pour l'assistant : le lien mène à SON espace. */
const forAssistant = (
  ports: ReportPorts,
  rows: AssistantOrderRow[],
  now: Date,
) =>
  rows.map((row) => digestRow(row, `${ports.siteUrl}/assistant/relances`, now));

/** Lignes pour le propriétaire : le lien mène à la commande dans l'administration. */
const forOwner = (ports: ReportPorts, rows: AssistantOrderRow[], now: Date) =>
  rows.map((row) =>
    digestRow(row, `${ports.siteUrl}/admin/commandes/${row.id}`, now),
  );

/** Rend la main à l'assistant : il reçoit la liste de ce qui attend. */
export async function handBack(
  ports: ReportPorts,
  assistant: Assistant,
  waiting: AssistantOrderRow[],
  now: Date = new Date(),
): Promise<void> {
  if (waiting.length === 0 || !assistant.email) return;
  await ports.sendToAssistants(
    reportRecipients([assistant], await ports.extraEmails()),
    forAssistant(ports, waiting, now),
  );
  await ports.markReported(waiting.map((row) => row.id));
}

/**
 * Prévient d'un événement d'absence. Quand l'absence commence, le propriétaire reçoit la liste de ce
 * qui attend ; quand elle se termine, l'assistant la reçoit à son tour. L'envoi précède toujours la
 * marque « fait » : s'il échoue, le passage automatique suivant recommence.
 */
export async function announce(
  ports: ReportPorts,
  kind: NoticeKind,
  assistant: Assistant,
  absence: Absence,
  now: Date = new Date(),
): Promise<void> {
  const starting =
    kind === "started" ||
    kind === "paused" ||
    (kind === "declared" && absence.start <= dayOf(now));
  const waiting =
    starting || kind === "ended" ? (await ports.batch()).waiting : [];

  await ports.sendOwnerNotice({
    kind,
    assistantName: assistant.name,
    absence,
    waiting: forOwner(ports, waiting, now),
  });

  if (starting) {
    await ports.markNotified(absence.id, "start");
    if (waiting.length > 0)
      await ports.markReported(waiting.map((row) => row.id));
  }
  if (kind === "ended") {
    await ports.markNotified(absence.id, "end");
    await handBack(ports, assistant, waiting, now);
  }
}

/**
 * Le passage automatique (9 h, 13 h, 19 h) : d'abord les débuts et les retours à annoncer, puis le
 * rapport des NOUVELLES commandes à relancer, à qui est là pour les traiter.
 */
export async function runFollowUpReport(
  ports: ReportPorts,
  assistants: Assistant[],
  now: Date = new Date(),
) {
  const today = dayOf(now);
  const absences = await ports.absences(assistants.map((a) => a.id));
  let notices = 0;
  for (const assistant of assistants) {
    const mine = absences.filter((a) => a.assistantId === assistant.id);
    for (const absence of mine) {
      const due = dueNotice(absence, mine, today);
      if (!due) continue;
      try {
        if (due === "silent_end") {
          await ports.markNotified(absence.id, "end");
        } else {
          await announce(
            ports,
            due === "start" ? "started" : "ended",
            assistant,
            absence,
            now,
          );
          notices += 1;
        }
      } catch (error) {
        // Un avis qui ne part pas ne doit jamais empêcher le rapport.
        console.error(
          `[disponibilite] avis non envoyé (${absence.id}) :`,
          error,
        );
      }
    }
  }

  const { available, absent } = splitByAvailability(
    assistants,
    absences,
    today,
  );
  const batch = await ports.batch();
  const audience = available.length > 0 ? "assistant" : "owner";
  if (batch.fresh.length > 0) {
    if (audience === "assistant") {
      await ports.sendToAssistants(
        reportRecipients(available, await ports.extraEmails()),
        forAssistant(ports, batch.fresh, now),
      );
    } else {
      await ports.sendToOwner(
        forOwner(ports, batch.fresh, now),
        absent.map(({ name, until }) => ({ name, until })),
      );
    }
    await ports.markReported(batch.fresh.map((row) => row.id));
  }
  return {
    audience,
    reported: batch.fresh.length,
    recovered: batch.recovered,
    unverified: batch.unverified,
    notices,
  };
}
