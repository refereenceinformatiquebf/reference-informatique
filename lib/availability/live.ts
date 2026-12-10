import "server-only";
import { prisma } from "@/lib/prisma/client";
import { SITE } from "@/lib/site";
import { listVerifiedFollowUps } from "@/lib/assistant/verified-follow-ups";
import { EXTRA_REPORT_EMAILS_KEY } from "@/lib/assistant/report-recipients";
import {
  sendAbsenceNotice,
  sendAssistantFollowUpDigest,
  sendCoverFollowUpDigest,
} from "@/lib/email/send";
import { listAbsencesSafe, markNotified } from "./server";
import type { Assistant, ReportPorts } from "./report-flow";

/** Les assistants qui ont une adresse : eux seuls peuvent recevoir un rapport. */
export async function listReportAssistants(): Promise<Assistant[]> {
  const profiles = await prisma.profile.findMany({
    where: { role: "ASSISTANT", email: { not: null } },
    select: { id: true, email: true, name: true },
  });
  return profiles.flatMap(({ id, email, name }) =>
    email ? [{ id, email, name }] : [],
  );
}

/** Les vrais branchements du rapport et des avis d'absence : base, SasPay, e-mails. */
export const livePorts: ReportPorts = {
  siteUrl: SITE.url,
  absences: (ids) => listAbsencesSafe(ids),
  // Adresses supplémentaires de l'assistant (une deuxième boîte), en plus de celle de son compte.
  extraEmails: async () =>
    (
      await prisma.siteSetting.findUnique({
        where: { key: EXTRA_REPORT_EMAILS_KEY },
      })
    )?.value,
  // Liste vérifiée auprès de SasPay : un client qui a payé n'y est jamais.
  async batch() {
    const { rows, recovered, unverified } = await listVerifiedFollowUps();
    const waiting = rows.filter((row) => !row.lastChase);
    const reported =
      waiting.length > 0
        ? await prisma.order.findMany({
            where: {
              id: { in: waiting.map((row) => row.id) },
              adminDigestSentAt: { not: null },
            },
            select: { id: true },
          })
        : [];
    const seen = new Set(reported.map((order) => order.id));
    return {
      waiting,
      fresh: waiting.filter((row) => !seen.has(row.id)),
      recovered,
      unverified,
    };
  },
  // Une commande n'est signalée qu'une seule fois, quel que soit le destinataire.
  async markReported(ids) {
    await prisma.order.updateMany({
      where: { id: { in: ids } },
      data: { adminDigestSentAt: new Date() },
    });
  },
  markNotified: (id, moment) => markNotified(id, moment),
  sendToAssistants: sendAssistantFollowUpDigest,
  sendToOwner: sendCoverFollowUpDigest,
  sendOwnerNotice: sendAbsenceNotice,
};
