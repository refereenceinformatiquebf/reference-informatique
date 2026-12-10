import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { AssistantPreviewBanner } from "@/components/admin/assistant-preview-banner";
import { AssistantTabs } from "@/components/admin/assistant-tabs";
import { AdminAction } from "@/components/admin/admin-action";
import { PayoutForm, RateForm } from "@/components/admin/commission-forms";
import { StockAdminView } from "@/components/admin/stock-admin-view";
import { CommissionView } from "@/components/assistant/commission-view";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { FicheStockPanel } from "@/components/stock/fiche-stock-panel";
import { StockCountsTiles } from "@/components/stock/stock-counts";
import { StockDrawForm } from "@/components/stock/stock-draw-form";
import { StockHistory } from "@/components/stock/stock-history";
import { buildAdminNav } from "@/lib/admin/nav";
import type { ActionResult } from "@/lib/admin/action";
import type { DrawState } from "@/lib/actions/assistant/stock";
import type { ImportState } from "@/lib/actions/admin/stock";
import { buildAssistantAlerts, buildAssistantNav } from "@/lib/assistant/nav";
import {
  buildLines,
  buildStatement,
  parseMonth,
  upcomingCommission,
  type CommissionClient,
  type CommissionOrder,
  type CommissionPayout,
  type RateStep,
} from "@/lib/assistant/commission";
import type { CommissionData } from "@/lib/assistant/commission-server";
import {
  clientMessage,
  lowStockKinds,
  summarizeStock,
  type StockKind,
  type StockStatus,
} from "@/lib/stock/rules";
import type { StockItemView } from "@/lib/stock/server";

/**
 * Fixtures des écrans « commission » et « licences et codes » : fausses données, sans connexion ni base.
 * Exclue de la production.
 *
 *   /dev/assistant-pro?vue=commission            la commission vue par l'assistant (aussi ?mois=2026-11)
 *   /dev/assistant-pro?vue=commission&espace=proprietaire   vue du propriétaire (taux, versements)
 *   /dev/assistant-pro?vue=licences              distribuer (aussi ?stock=bas | vide)
 *   /dev/assistant-pro?vue=stock                 stock du propriétaire (aussi ?etat=vide)
 *   /dev/assistant-pro?vue=fiche                 panneau « Licences et codes » d'une fiche
 *   …&apercu=1                                   (côté assistant) l'aperçu du propriétaire : bandeau + lecture seule
 */
async function noopSignOut() {
  "use server";
}
async function noopAction(): Promise<ActionResult> {
  "use server";
  return { ok: true, message: "Action simulée." };
}
async function drawFixture(
  _state: DrawState,
  formData: FormData,
): Promise<DrawState> {
  "use server";
  // Comme le vrai serveur : un client (fiche ou nom) est FACULTATIF ; sans client, pas de lien WhatsApp.
  const withClient =
    String(formData.get("ficheId") ?? "") !== "" ||
    String(formData.get("clientName") ?? "").trim() !== "";
  const text = clientMessage("CODE_4", "6653", {
    firstName: withClient ? "Awa" : null,
  });
  return {
    ok: true,
    message: withClient
      ? "Code 4 chiffres attribué à Awa Ouédraogo."
      : "Code 4 chiffres prêt : copiez-le et donnez-le à votre client.",
    result: {
      kind: "CODE_4",
      value: "6653",
      clientName: withClient ? "Awa Ouédraogo" : null,
      text,
      whatsappUrl: withClient ? "https://wa.me/22670123456?text=Bonjour" : null,
      ficheId: null,
    },
  };
}
async function importFixture(): Promise<ImportState> {
  "use server";
  return {
    ok: true,
    message: "48 valeurs ajoutées, 2 déjà présentes (ignorées), 1 refusée.",
    added: 48,
    ignored: 2,
    invalid: [{ raw: "#0001", reason: "Format non reconnu." }],
  };
}

const NOW = new Date("2026-12-20T10:00:00Z");
const at = (iso: string) => new Date(iso);

const STEPS: RateStep[] = [{ effectiveFrom: "2026-01-01", rateBp: 4000 }];
const names = [
  "Awa Ouédraogo",
  "Jean-Marc N'Tcha",
  "Fatou Diallo",
  "Mamadou Traoré",
  "Aminata Sawadogo",
];

const ORDERS: CommissionOrder[] = [
  ...Array.from({ length: 9 }, (_, i) => ({
    id: `${String(i + 10).padStart(8, "a")}-1111-4222-8333-444455556666`,
    amount: i % 3 === 0 ? 9900 : 4000,
    status: "PAYE" as const,
    createdAt: at("2026-12-01T09:00:00Z"),
    paidAt: at(`2026-12-${String(2 + i * 2).padStart(2, "0")}T10:00:00Z`),
    clientName: names[i % 5],
    productName: "Pack Activation Windows 10/11 + Office 365",
    // Deux ventes dont l'assistant a noté lui-même le paiement (marque + motif).
    validation:
      i === 6
        ? { byThisAssistant: true, note: "Wave, référence 4471-882" }
        : i === 8
          ? { byThisAssistant: true, note: "Espèces reçues en main propre" }
          : null,
  })),
  {
    id: "bbbbbbbb-1111-4222-8333-444455556666",
    amount: 4000,
    status: "PAYE",
    createdAt: at("2026-11-10T09:00:00Z"),
    paidAt: at("2026-11-12T10:00:00Z"),
    clientName: "Issa Compaoré",
    productName: "Pack Activation Windows 10/11 + Office 365",
  },
  {
    id: "cccccccc-1111-4222-8333-444455556666",
    amount: 5000,
    status: "EN_ATTENTE",
    createdAt: at("2026-12-18T09:00:00Z"),
    paidAt: null,
    clientName: "Rasmata Zongo",
    productName: "Pack de Formations Complètes",
  },
];
const CLIENTS: CommissionClient[] = [
  {
    id: "dddddddd-1111-4222-8333-444455556666",
    firstName: "Fatou",
    lastName: "Diallo",
    serviceName: "Activation de Windows 11",
    amountPaid: 4000,
    servedOn: at("2026-12-05T00:00:00Z"),
    archivedAt: null,
  },
  {
    id: "eeeeeeee-1111-4222-8333-444455556666",
    firstName: "Aminata",
    lastName: "Sawadogo",
    serviceName: "Activation de Windows + Office",
    amountPaid: 9000,
    servedOn: at("2026-12-12T00:00:00Z"),
    archivedAt: null,
  },
  {
    id: "ffffffff-1111-4222-8333-444455556666",
    firstName: "Issa",
    lastName: "Compaoré",
    serviceName: "Activation de Windows 11",
    amountPaid: 3500,
    servedOn: at("2026-11-20T00:00:00Z"),
    archivedAt: null,
  },
];
const PAYOUTS: CommissionPayout[] = [
  {
    id: "p1",
    amount: 4000,
    paidOn: at("2026-11-30T00:00:00Z"),
    method: "Mobile Money",
    note: "Commission de novembre",
    voidedAt: null,
    voidReason: null,
  },
  {
    id: "p2",
    amount: 10000,
    paidOn: at("2026-12-10T00:00:00Z"),
    method: "Espèces",
    note: "Acompte de décembre",
    voidedAt: null,
    voidReason: null,
  },
  {
    id: "p3",
    amount: 999,
    paidOn: at("2026-12-11T00:00:00Z"),
    method: "Virement",
    note: null,
    voidedAt: at("2026-12-11T12:00:00Z"),
    voidReason: "Saisi deux fois",
  },
];

function commissionData(empty: boolean): CommissionData {
  const lines = empty ? [] : buildLines(ORDERS, CLIENTS, STEPS);
  const payouts = empty ? [] : PAYOUTS;
  return {
    steps: empty ? [] : STEPS,
    currentRateBp: empty ? 0 : 4000,
    lines,
    payouts,
    statement: buildStatement(lines, payouts, NOW),
    upcoming: empty
      ? { count: 0, amount: 0, commission: 0 }
      : upcomingCommission(ORDERS, STEPS, "2026-12-20"),
  };
}

const item = (
  over: Partial<StockItemView> &
    Pick<StockItemView, "id" | "kind" | "value" | "status">,
): StockItemView => ({
  lot: "Lot mixte 3",
  receivedAt: at("2026-12-10T08:00:00Z"),
  sentAt: null,
  sentById: null,
  sentByLabel: null,
  clientName: null,
  clientPhone: null,
  whatsappClientId: null,
  note: null,
  withdrawnAt: null,
  withdrawReason: null,
  ...over,
});

const sent = (
  id: string,
  kind: StockKind,
  value: string,
  client: string,
  phone: string | null,
  when: string,
): StockItemView =>
  item({
    id,
    kind,
    value,
    status: "ENVOYE",
    sentAt: at(when),
    sentById: "a1",
    sentByLabel: "alex@exemple.com",
    clientName: client,
    clientPhone: phone,
  });

const ITEMS: StockItemView[] = [
  sent(
    "i1",
    "CODE_4",
    "6653",
    "Awa Ouédraogo",
    "+226 70123456",
    "2026-12-19T09:00:00Z",
  ),
  sent(
    "i2",
    "LICENCE_EN_LIGNE",
    "EXPERT-DU-NUMERIQUE-GQUKD-QD7NR",
    "Jean-Marc N'Tcha",
    "+225 0712345678",
    "2026-12-18T15:00:00Z",
  ),
  sent(
    "i3",
    "LICENCE_HORS_LIGNE",
    "EXPERT-KRXQP-MYNAA-7DVSX",
    "Aminata Fatoumata Rasmata Ouédraogo-Sawadogo",
    null,
    "2026-12-17T11:00:00Z",
  ),
  item({ id: "i4", kind: "CODE_4", value: "1743", status: "DISPONIBLE" }),
  item({
    id: "i5",
    kind: "CODE_4",
    value: "4502",
    status: "RETIRE",
    withdrawnAt: at("2026-12-16T10:00:00Z"),
    withdrawReason: "Refusé par le site d'activation",
  }),
];

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function counts(stock: string | undefined) {
  const make = (kind: StockKind, available: number, sentCount: number) => [
    ...Array.from({ length: available }, () => ({
      kind,
      status: "DISPONIBLE" as StockStatus,
    })),
    ...Array.from({ length: sentCount }, () => ({
      kind,
      status: "ENVOYE" as StockStatus,
    })),
  ];
  if (stock === "vide")
    return summarizeStock([
      ...make("CODE_4", 0, 50),
      ...make("LICENCE_EN_LIGNE", 0, 50),
      ...make("LICENCE_HORS_LIGNE", 0, 50),
    ]);
  if (stock === "bas")
    return summarizeStock([
      ...make("CODE_4", 7, 43),
      ...make("LICENCE_EN_LIGNE", 50, 0),
      ...make("LICENCE_HORS_LIGNE", 0, 50),
    ]);
  return summarizeStock([
    ...make("CODE_4", 41, 9),
    ...make("LICENCE_EN_LIGNE", 47, 3),
    ...make("LICENCE_HORS_LIGNE", 48, 2),
  ]);
}

export default async function AssistantProFixturePage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;
  const view = one(params.vue) ?? "commission";
  const owner = one(params.espace) === "proprietaire";
  const empty = one(params.etat) === "vide";
  const stockState = one(params.stock);
  const preview = one(params.apercu) === "1";
  const month = parseMonth(one(params.mois), NOW);
  const stockCounts = counts(stockState);
  const low = lowStockKinds(stockCounts);

  let body: React.ReactNode;
  if (view === "commission") {
    const data = commissionData(empty);
    body = (
      <CommissionView
        data={data}
        month={month}
        basePath="/dev/assistant-pro"
        pdfHref="#pdf"
        mode={owner ? "owner" : "assistant"}
        title={owner ? "Alex KABORE" : "Ma commission"}
        subtitle={
          owner
            ? "nosservicesnumeriques1.bf@gmail.com"
            : "Vous touchez 40 % de tout ce que vous encaissez."
        }
        back={owner ? { href: "#", label: "Équipe" } : undefined}
        tabs={
          owner ? (
            <AssistantTabs
              assistantId="a1"
              name="Alex KABORE"
              active="commission"
            />
          ) : undefined
        }
        payoutActions={(payoutId) => (
          <AdminAction
            action={noopAction}
            hidden={{ payoutId }}
            label="Annuler"
            variant="ghost"
            size="sm"
            confirm={{
              title: "Annuler ce versement ?",
              confirmLabel: "Annuler le versement",
              reasonLabel: "Motif (journalisé)",
              reasonRequired: true,
            }}
          />
        )}
      >
        {owner ? (
          <>
            <RateForm
              action={noopAction}
              assistantId="a1"
              currentPercent="40"
              today="2026-12-20"
              history={data.steps.map((s) => ({
                from: s.effectiveFrom,
                label: "40 %",
              }))}
            />
            <PayoutForm
              action={noopAction}
              assistantId="a1"
              today="2026-12-20"
              balanceLabel={`${data.statement.totals.balance} F CFA`}
            />
          </>
        ) : null}
      </CommissionView>
    );
  } else if (view === "licences") {
    body = (
      <>
        <AdminHeader
          title="Licences et codes"
          subtitle="Prenez un code d'activation ou une licence dans le stock et envoyez-le à votre client sur WhatsApp."
        />
        <div className="flex flex-col gap-6">
          <StockCountsTiles counts={stockCounts} />
          <Panel
            title="Distribuer"
            subtitle="La valeur est attribuée au client et ne sera plus proposée à personne d'autre."
          >
            <StockDrawForm
              action={drawFixture}
              available={{
                CODE_4: stockCounts.CODE_4.available,
                LICENCE_EN_LIGNE: stockCounts.LICENCE_EN_LIGNE.available,
                LICENCE_HORS_LIGNE: stockCounts.LICENCE_HORS_LIGNE.available,
              }}
              fiches={[
                {
                  id: "3f9a1c7b-1111-4222-8333-444455556666",
                  name: "Awa Ouédraogo",
                  phone: "+226 70123456",
                },
                {
                  id: "7a2b9c1d-2222-4333-8444-555566667777",
                  name: "Jean-Marc N'Tcha",
                  phone: "+225 0712345678",
                },
              ]}
            />
          </Panel>
          <Panel
            title="Mes envois"
            subtitle="Les licences et les codes que vous avez remis à vos clients"
          >
            <StockHistory
              items={ITEMS.filter((i) => i.status === "ENVOYE")}
              now={NOW}
            />
          </Panel>
        </div>
      </>
    );
  } else if (view === "fiche") {
    body = (
      <>
        <AdminHeader
          title="Awa Ouédraogo"
          subtitle="Activation de Windows 11"
        />
        <div className="max-w-3xl">
          <FicheStockPanel
            items={[ITEMS[0], ITEMS[1]]}
            distributeHref={(kind) => `#distribuer-${kind}`}
            now={NOW}
          />
        </div>
      </>
    );
  } else {
    body = (
      <StockAdminView
        counts={stockCounts}
        items={empty ? [] : ITEMS}
        assistants={[{ id: "a1", label: "Alex KABORE" }]}
        filters={{}}
        importAction={importFixture}
        restockAction={noopAction}
        withdrawAction={noopAction}
        now={NOW}
      />
    );
  }

  const adminSide = owner || view === "stock";
  return adminSide ? (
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
      activePath={
        view === "stock" ? "/admin/licences-assistant" : "/admin/equipe"
      }
      admin={{ name: "Aïssata Ouédraogo", email: "aissata@exemple.com" }}
      signOutAction={noopSignOut}
    >
      {body}
    </AdminShell>
  ) : (
    <AdminShell
      space="assistant"
      groups={buildAssistantNav(2, low.length)}
      alerts={buildAssistantAlerts(2, low)}
      mode="absent"
      activePath={
        view === "licences" ? "/assistant/licences" : "/assistant/commission"
      }
      admin={{ name: "Alex Kaboré", email: "alex@exemple.com" }}
      signOutAction={noopSignOut}
      signOutLabel={preview ? "Quitter l'aperçu" : undefined}
    >
      {preview ? (
        <>
          <AssistantPreviewBanner name="Alex Kaboré" stopAction={noopSignOut} />
          <fieldset
            disabled
            data-apercu="lecture-seule"
            className="m-0 min-w-0 border-0 p-0"
          >
            {body}
          </fieldset>
        </>
      ) : (
        body
      )}
    </AdminShell>
  );
}
