import { notFound } from "next/navigation";
import {
  AbsenceBanner,
  AbsenceSection,
} from "@/components/admin/availability-summary";
import { AdminShell } from "@/components/admin/admin-shell";
import { PauseControl } from "@/components/admin/pause-control";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { AvailabilityView } from "@/components/assistant/availability-view";
import type { ActionResult } from "@/lib/admin/action";
import { buildAdminNav } from "@/lib/admin/nav";
import { buildAssistantAlerts, buildAssistantNav } from "@/lib/assistant/nav";
import { noticeCopy } from "@/lib/availability/notice-copy";
import type { NoticeKind } from "@/lib/availability/report-flow";
import {
  OPEN_END,
  addDays,
  checkPeriod,
  dayOf,
  periodLabel,
  type Absence,
} from "@/lib/availability/rules";
import { AssistantAbsenceEmail } from "@/lib/email/templates/assistant-absence";
import {
  PendingOrdersDigestEmail,
  type PendingOrderDigestRow,
} from "@/lib/email/templates/pending-orders-digest";

/**
 * Fixtures de la disponibilité : fausses données, sans connexion ni base. Exclue de la production.
 *
 *   /dev/disponibilite                      la page de l'assistant, disponible
 *   /dev/disponibilite?etat=absent          la page de l'assistant, absent aujourd'hui
 *   /dev/disponibilite?etat=pause           la page de l'assistant, mis en pause par le propriétaire
 *   /dev/disponibilite?vue=proprietaire     ce que voit le propriétaire (aussi ?etat=absent | pause)
 *   /dev/disponibilite?vue=emails           les e-mails envoyés au propriétaire
 */
async function noopSignOut() {
  "use server";
}
async function declareFixture(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  "use server";
  const check = checkPeriod(
    {
      start: String(formData.get("start") ?? ""),
      end: String(formData.get("end") ?? ""),
    },
    [],
    dayOf(new Date()),
  );
  return check.ok
    ? {
        ok: true,
        message: `Absence enregistrée ${periodLabel(check.start, check.end)}. Le propriétaire est prévenu par e-mail.`,
      }
    : { ok: false, message: check.message };
}
async function stopFixture(): Promise<ActionResult> {
  "use server";
  return { ok: true, message: "Action simulée." };
}

function fixtures(away: boolean, paused = false): Absence[] {
  const today = dayOf(new Date());
  const make = (
    id: string,
    from: number,
    to: number,
    over: Partial<Absence> = {},
  ): Absence => ({
    id,
    assistantId: "alex",
    start: addDays(today, from),
    end: addDays(today, to),
    reason: null,
    byOwner: false,
    createdAt: new Date(),
    cancelledAt: null,
    startNotifiedAt: new Date(),
    endNotifiedAt: null,
    ...over,
  });
  return [
    ...(away ? [make("maintenant", 0, 2, { reason: "Voyage à Bobo" })] : []),
    ...(paused ? [make("pause", 0, 0, { end: OPEN_END, byOwner: true })] : []),
    make("bientot", 8, 11, { reason: "Examens", startNotifiedAt: null }),
    make("passee", -20, -18),
    make("annulee", -6, -5, {
      cancelledAt: new Date(Date.now() - 8 * 86_400_000),
    }),
  ];
}

const rows: PendingOrderDigestRow[] = [
  ["Awa Ouédraogo", "Pack Activation Windows + Office", 4000],
  ["Moussa Traoré", "Formation Technicien PC", 6000],
].map(([clientName, productName, amount], index) => ({
  reference: `3F9A1C7${index}`,
  clientName: String(clientName),
  clientPhone: "+226 70 12 34 56",
  clientCountry: null,
  clientEmail: null,
  productName: String(productName),
  amount: Number(amount),
  status: "EN_ATTENTE" as const,
  createdAgo: "il y a 3 h",
  whatsappUrl: "https://wa.me/22670123456",
  adminUrl: "https://reference-informatique.com/admin/commandes/exemple",
}));

export default async function DisponibiliteFixturePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { vue, etat } = await searchParams;
  const away = etat === "absent";
  const paused = etat === "pause";
  const absences = fixtures(away, paused);
  const today = dayOf(new Date());

  if (vue === "emails") {
    const kinds: NoticeKind[] = [
      "declared",
      "started",
      "paused",
      "returned",
      "ended",
      "cancelled",
    ];
    const declared = fixtures(true)[0];
    const pause = fixtures(false, true)[0];
    return (
      <div className="flex flex-col gap-10 bg-neutral-200 px-4 py-10">
        {kinds.map((kind) => {
          const waiting = kind === "cancelled" ? [] : rows;
          const copy = noticeCopy({
            kind,
            assistantName: "Alex KABORE",
            absence: kind === "paused" ? pause : declared,
            waiting,
          });
          return (
            <section key={kind} data-email={kind}>
              <p className="mb-2 text-center text-sm font-semibold">
                Objet : {copy.subject}
              </p>
              <AssistantAbsenceEmail
                heading={copy.subject}
                paragraphs={copy.paragraphs}
                waiting={copy.showWaiting ? waiting : []}
                adminUrl="https://reference-informatique.com/admin/equipe"
              />
            </section>
          );
        })}
        <section data-email="rapport">
          <p className="mb-2 text-center text-sm font-semibold">
            Rapport pendant l&apos;absence
          </p>
          <PendingOrdersDigestEmail
            rows={rows}
            note="Alex KABORE est indisponible jusqu'au 12 décembre 2026. C'est vous qui recevez les commandes à relancer pendant ce temps."
          />
        </section>
      </div>
    );
  }

  if (vue === "proprietaire") {
    return (
      <AdminShell
        groups={buildAdminNav({
          quotes: 0,
          messages: 0,
          deliveries: 0,
          toPrepare: 0,
          enRoute: 0,
          whatsapp: 0,
        })}
        alerts={[]}
        mode="live"
        activePath="/admin/equipe"
        admin={{ name: "Aïssata Ouédraogo", email: "aissata@exemple.com" }}
        signOutAction={noopSignOut}
      >
        <AdminHeader title="Équipe" subtitle="Exemple" />
        <div className="space-y-6">
          <AbsenceBanner
            team={[{ id: "alex", name: "Alex KABORE", absences }]}
            today={today}
          />
          <Panel title="Alex KABORE" subtitle="alex@exemple.com">
            <AbsenceSection
              absences={absences}
              today={today}
              controls={
                <PauseControl
                  assistant={{ id: "alex", name: "Alex KABORE" }}
                  away={away || paused}
                  today={today}
                  pauseAction={stopFixture}
                  resumeAction={stopFixture}
                />
              }
            />
          </Panel>
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell
      space="assistant"
      groups={buildAssistantNav(2, 0)}
      alerts={buildAssistantAlerts(2, [])}
      mode="absent"
      activePath="/assistant/disponibilite"
      admin={{ name: "Alex Kaboré", email: "alex@exemple.com" }}
      signOutAction={noopSignOut}
    >
      <AvailabilityView
        absences={absences}
        today={today}
        declareAction={declareFixture}
        stopAction={stopFixture}
      />
    </AdminShell>
  );
}
