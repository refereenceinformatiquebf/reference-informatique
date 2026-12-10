import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { AdminWhatsappClientsView } from "@/components/admin/whatsapp-clients-view";
import { AssistantClientsView } from "@/components/assistant/clients-view";
import { ClientActions } from "@/components/whatsapp-clients/client-actions";
import { ClientDetail } from "@/components/whatsapp-clients/client-detail";
import { ClientForm } from "@/components/whatsapp-clients/client-form";
import { EmailPreview } from "@/components/whatsapp-clients/email-preview";
import {
  EMPTY_CLIENT_VALUES,
  toFormValues,
} from "@/components/whatsapp-clients/form-values";
import { buildAdminNav } from "@/lib/admin/nav";
import { buildAssistantAlerts, buildAssistantNav } from "@/lib/assistant/nav";
import type { ActionResult } from "@/lib/admin/action";
import {
  renderWhatsappClientConfirmationPreview,
  renderWhatsappClientReceiptPreview,
} from "@/lib/email/send";
import {
  EDIT_LOCKED_MESSAGE,
  parseClientFilters,
  suggestServices,
  summarizeClients,
  type ClientView,
} from "@/lib/whatsapp-clients/rules";
import type { ClientEventView } from "@/lib/whatsapp-clients/server";
import type { ClientFormState } from "@/lib/whatsapp-clients/actions-core";

/**
 * Fixtures de la base « Clients WhatsApp » : fausses données, sans connexion ni base. Exclue de la
 * production.
 *
 *   /dev/clients-whatsapp                          assistant : liste
 *   ?vue=vide | nouveau | fiche | archivee | modifier | doublon | erreurs
 *   ?espace=admin                                  administration : liste (aussi ?vue=fiche | vide)
 *   ?emails=1                                      envoi d'e-mails activé
 */
async function noopSignOut() {
  "use server";
}
async function noopAction(): Promise<ActionResult> {
  "use server";
  return { ok: true, message: "Action simulée." };
}
async function noopForm(): Promise<ClientFormState> {
  "use server";
  return { ok: true, message: "Simulé." };
}
async function duplicateForm(): Promise<ClientFormState> {
  "use server";
  return {
    ok: false,
    message:
      "Ce numéro est déjà enregistré. S'il s'agit d'un autre service pour le même client, enregistrez quand même.",
    duplicates: [
      {
        name: "Awa Ouédraogo",
        service: "Activation de Windows 11",
        servedOn: "2026-12-09",
      },
    ],
  };
}
async function errorsForm(): Promise<ClientFormState> {
  "use server";
  return {
    ok: false,
    message: "Vérifiez les champs signalés.",
    errors: {
      firstName: ["Indiquez le prénom."],
      phone: ["Indiquez un numéro valide (au moins 8 chiffres)."],
      email: ["Cette adresse e-mail semble incorrecte."],
      serviceName: ["Indiquez le service payé par le client."],
      amountPaid: ["Indiquez un montant en chiffres (par exemple 4000)."],
    },
  };
}

const NOW = new Date("2026-12-10T12:00:00Z");
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);

const base: ClientView = {
  id: "3f9a1c7b-1111-4222-8333-444455556666",
  firstName: "Awa",
  lastName: "Ouédraogo",
  phone: "+226 70123456",
  email: "awa.ouedraogo@exemple.com",
  serviceName: "Activation de Windows 11",
  amountPaid: 4000,
  servedOn: new Date("2026-12-10T00:00:00Z"),
  notes: "Guidée sur WhatsApp, activation en 10 minutes.",
  createdById: "aaaaaaaa-0000-4000-8000-000000000001",
  createdByLabel: "issa@exemple.com",
  emailSentAt: ago(2),
  emailSendCount: 1,
  receiptNumber: "REC-2026-000123",
  receiptIssuedAt: ago(1.5),
  receiptEmailedAt: null,
  receiptEmailCount: 0,
  archivedAt: null,
  archiveReason: null,
  createdAt: ago(3),
};

const CLIENTS: ClientView[] = [
  base,
  {
    ...base,
    id: "7a2b9c1d-2222-4333-8444-555566667777",
    firstName: "Jean-Marc",
    lastName: "N'Tcha de la Croix",
    phone: "+225 0712345678",
    email:
      "une-adresse-vraiment-tres-longue-pour-tester-le-retour-a-la-ligne@exemple-de-domaine.com",
    serviceName: "Activation de Windows + Office",
    amountPaid: 9000,
    notes: null,
    emailSentAt: null,
    emailSendCount: 0,
    receiptNumber: null,
    receiptIssuedAt: null,
    createdByLabel: "fatou@exemple.com",
    createdById: "bbbbbbbb-0000-4000-8000-000000000002",
    createdAt: ago(26),
  },
  {
    ...base,
    id: "9c3d1e2f-3333-4444-8555-666677778888",
    firstName: "Mamadou",
    lastName: "Traoré",
    phone: "+223 76001122",
    email: null,
    serviceName: "Dépannage / maintenance PC",
    amountPaid: null,
    notes: null,
    emailSentAt: null,
    emailSendCount: 0,
    receiptNumber: null,
    receiptIssuedAt: null,
    createdAt: ago(80),
  },
  {
    ...base,
    id: "b1c2d3e4-4444-4555-8666-777788889999",
    firstName: "Aminata Fatoumata",
    lastName: "Rasmata Ouédraogo-Sawadogo",
    phone: "+221 770011223",
    email: "aminata@exemple.com",
    serviceName:
      "Un service avec un intitulé très long pour vérifier la troncature et le retour à la ligne",
    amountPaid: 15000,
    emailSentAt: null,
    emailSendCount: 0,
    receiptNumber: null,
    receiptIssuedAt: null,
    archivedAt: ago(10),
    archiveReason: "Doublon saisi par erreur",
    createdAt: ago(200),
  },
];

const EVENTS: ClientEventView[] = [
  {
    id: "e5",
    type: "RECU_EMIS",
    detail: "REC-2026-000123 · 4000 F CFA",
    actorLabel: "issa@exemple.com",
    createdAt: ago(1.5),
  },
  {
    id: "e4",
    type: "EMAIL_ENVOYE",
    detail: "À awa.ouedraogo@exemple.com.",
    actorLabel: "issa@exemple.com",
    createdAt: ago(2),
  },
  {
    id: "e3",
    type: "CONTACTE",
    detail: "Par WhatsApp.",
    actorLabel: "issa@exemple.com",
    createdAt: ago(2.5),
  },
  {
    id: "e2",
    type: "MODIFIE",
    detail: "Modifié : téléphone.",
    actorLabel: "issa@exemple.com",
    createdAt: ago(2.8),
  },
  {
    id: "e1",
    type: "CREE",
    detail: "Activation de Windows 11 · 4000 F CFA",
    actorLabel: "issa@exemple.com",
    createdAt: ago(3),
  },
];

type Search = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

export default async function ClientsWhatsappFixturePage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;
  const admin = one(params.espace) === "admin";
  const view = one(params.vue) ?? "liste";
  const emailsEnabled = one(params.emails) === "1";
  // ?edition=temps | verrou : la fenêtre de correction de 24 h de l'assistant (voir editStatus)
  const edition = one(params.edition);
  const edit =
    edition === "verrou"
      ? { allowed: false, note: EDIT_LOCKED_MESSAGE }
      : edition === "temps"
        ? {
            allowed: true,
            note: "Vous pouvez encore modifier cette fiche pendant 5 h 12 (24 h après l'enregistrement).",
          }
        : undefined;
  const today = "2026-12-10";

  const confirmation = await renderWhatsappClientConfirmationPreview({
    firstName: "Awa",
    serviceName: "Activation de Windows 11",
    amountPaid: 4000,
    servedOn: new Date(`${today}T00:00:00Z`),
  });
  const receipt = await renderWhatsappClientReceiptPreview({
    firstName: "Awa",
    serviceName: "Activation de Windows 11",
    amountPaid: 4000,
    receiptNumber: "REC-2026-000123",
  });

  const mine = CLIENTS.filter((c) => c.createdById === base.createdById);
  const list = view === "vide" ? [] : admin ? CLIENTS : mine;
  const detail =
    view === "archivee"
      ? CLIENTS[3]
      : view === "fiche-sans"
        ? CLIENTS[2]
        : CLIENTS[0];
  const suggestions = suggestServices([
    "Activation de Windows 11",
    "Activation de Windows 11",
    "Réparation écran",
  ]);
  const space = admin ? "/admin/clients-whatsapp" : "/assistant/clients";

  const actions = {
    contacted: noopAction,
    sendEmail: noopAction,
    sendReceipt: noopAction,
    archive: noopAction,
    restore: noopAction,
    ...(admin ? { remove: noopAction } : {}),
  };

  const body = (() => {
    if (view === "nouveau" || view === "doublon" || view === "erreurs") {
      return (
        <>
          <AdminHeader
            back={{
              href: space,
              label: admin ? "Clients WhatsApp" : "Mes clients",
            }}
            title="Nouveau client WhatsApp"
            subtitle="Un client que vous avez guidé sur WhatsApp : son identité, son téléphone, son e-mail et le service qu'il a payé."
          />
          <div className="flex max-w-3xl flex-col gap-6">
            <Panel>
              <ClientForm
                action={
                  view === "doublon"
                    ? duplicateForm
                    : view === "erreurs"
                      ? errorsForm
                      : noopForm
                }
                mode="create"
                values={
                  view === "nouveau"
                    ? EMPTY_CLIENT_VALUES(today)
                    : { ...toFormValues(base), id: undefined }
                }
                suggestions={suggestions}
                today={today}
                emailsEnabled={emailsEnabled}
                detailBase={space}
                cancelHref={space}
              />
            </Panel>
            {emailsEnabled ? (
              <Panel title="Le message envoyé au client">
                <EmailPreview
                  title="l'e-mail de confirmation"
                  subject={confirmation.subject}
                  html={confirmation.html}
                />
              </Panel>
            ) : null}
          </div>
        </>
      );
    }
    if (view === "modifier") {
      return (
        <>
          <AdminHeader
            back={{ href: "?vue=fiche", label: "Retour à la fiche" }}
            title="Modifier Awa Ouédraogo"
            subtitle="Corrigez une faute de frappe ou complétez la fiche."
          />
          <Panel className="max-w-3xl">
            <ClientForm
              action={noopForm}
              mode="edit"
              values={toFormValues(base)}
              suggestions={suggestions}
              today={today}
              emailsEnabled={emailsEnabled}
              detailBase={space}
              cancelHref={space}
              receiptNumber={base.receiptNumber}
              editNote={edit?.allowed ? edit.note : null}
            />
          </Panel>
        </>
      );
    }
    if (view === "fiche" || view === "archivee" || view === "fiche-sans") {
      return (
        <>
          <AdminHeader
            back={{
              href: space,
              label: admin ? "Clients WhatsApp" : "Mes clients",
            }}
            title={`${detail.firstName} ${detail.lastName}`}
            subtitle={detail.serviceName}
          />
          <p
            role="status"
            className="bg-success-bg text-success-text mb-5 rounded-md px-4 py-3 text-sm"
          >
            Fiche enregistrée. L&apos;e-mail de confirmation est parti.
          </p>
          <div className="max-w-3xl">
            <ClientDetail
              client={detail}
              events={EVENTS}
              emailsEnabled={emailsEnabled}
              showAuthor={admin}
              now={NOW}
            >
              <ClientActions
                client={detail}
                emailsEnabled={emailsEnabled}
                receiptHref="#recu"
                editHref="?vue=modifier"
                edit={edit}
                actions={actions}
              />
              {emailsEnabled && detail.email ? (
                <div className="border-line bg-paper shadow-card rounded-2xl border p-4 sm:p-6">
                  <EmailPreview
                    title="le message que recevra ce client"
                    subject={confirmation.subject}
                    html={confirmation.html}
                  />
                </div>
              ) : null}
            </ClientDetail>
          </div>
        </>
      );
    }
    if (admin) {
      return (
        <AdminWhatsappClientsView
          clients={list}
          authors={[
            {
              id: "aaaaaaaa-0000-4000-8000-000000000001",
              label: "issa@exemple.com",
              count: 3,
            },
            {
              id: "bbbbbbbb-0000-4000-8000-000000000002",
              label: "fatou@exemple.com",
              count: 1,
            },
          ]}
          services={[
            ["Activation de Windows 11", 1],
            ["Activation de Windows + Office", 1],
          ]}
          filters={parseClientFilters({})}
          page={1}
          emailsEnabled={emailsEnabled}
          switchAction={noopAction}
          confirmation={confirmation}
          receipt={receipt}
          now={NOW}
        />
      );
    }
    return (
      <AssistantClientsView
        summary={summarizeClients(mine, NOW)}
        shown={list.filter((c) => !c.archivedAt)}
        archived={false}
        emailsEnabled={emailsEnabled}
        now={NOW}
      />
    );
  })();

  return admin ? (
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
      activePath="/admin/clients-whatsapp"
      admin={{ name: "Aïssata Ouédraogo", email: "aissata@exemple.com" }}
      signOutAction={noopSignOut}
    >
      {body}
    </AdminShell>
  ) : (
    <AdminShell
      space="assistant"
      groups={buildAssistantNav(3)}
      alerts={buildAssistantAlerts(3)}
      mode="absent"
      activePath="/assistant/clients"
      admin={{ name: "Issa Sawadogo", email: "issa@exemple.com" }}
      signOutAction={noopSignOut}
    >
      {body}
    </AdminShell>
  );
}
