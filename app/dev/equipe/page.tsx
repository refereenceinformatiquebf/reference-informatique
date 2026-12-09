import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminHeader, EmptyState, Panel } from "@/components/admin/ui";
import { AssistantCard } from "@/components/admin/team-overview";
import { AddAssistantForm } from "@/app/admin/equipe/add-assistant-form";
import { IconGroupe } from "@/components/icons";
import { buildAdminAlerts, buildAdminNav } from "@/lib/admin/nav";
import type { AssistantOverview } from "@/lib/team/queries";
import { summarizeDates, summarizeOrders } from "@/lib/team/summary";

/**
 * Fixture de l'écran « Équipe » du propriétaire : fausses données, sans connexion.
 * Exclue de la production.  /dev/equipe   |   /dev/equipe?vue=vide
 */
async function noopSignOut() {
  "use server";
}

const NOW = new Date("2026-12-10T15:30:00Z");
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);

const ORDERS = [
  { createdAt: ago(2), status: "EN_ATTENTE" as const, amount: 4000 },
  { createdAt: ago(5), status: "PAYE" as const, amount: 5000 },
  { createdAt: ago(30), status: "PAYE" as const, amount: 9900 },
  { createdAt: ago(24 * 6), status: "ECHOUE" as const, amount: 4000 },
  { createdAt: ago(24 * 20), status: "PAYE" as const, amount: 4000 },
];
const CHASES = [ago(1), ago(3), ago(26), ago(24 * 9)];

const ASSISTANTS: AssistantOverview[] = [
  {
    id: "a1",
    name: "Issa Sawadogo",
    email: "issa@exemple.com",
    joinedAt: ago(24 * 40),
    orders: summarizeOrders(ORDERS, NOW),
    chases: summarizeDates(CHASES, NOW),
    lastActivity: ago(1),
    recent: [
      {
        id: "00000000-0000-4000-8000-000000000001",
        ref: "3F9A1C7B",
        clientName: "Awa Ouédraogo",
        productName: "Pack Activation Windows 10/11 + Office 365 à vie",
        amount: 4000,
        status: "EN_ATTENTE",
        createdAt: ago(2),
      },
      {
        id: "00000000-0000-4000-8000-000000000002",
        ref: "7A2B9C1D",
        clientName: "Mamadou Traoré",
        productName: "Pack Activation Office 2024 Mac à vie",
        amount: 5000,
        status: "PAYE",
        createdAt: ago(5),
      },
      {
        id: "00000000-0000-4000-8000-000000000003",
        ref: "9C3D1E2F",
        clientName: "Aminata Fatoumata Rasmata Ouédraogo-Sawadogo",
        productName:
          "Pack de Formations Complètes : Excel, Word, PowerPoint, Access et IA",
        amount: 9900,
        status: "PAYE",
        createdAt: ago(30),
      },
    ],
  },
  {
    id: "a2",
    name: "Aminata Kaboré",
    email: "aminata@exemple.com",
    joinedAt: ago(24 * 3),
    orders: summarizeOrders([], NOW),
    chases: summarizeDates([], NOW),
    lastActivity: null,
    recent: [],
  },
];

export default async function TeamFixturePage({
  searchParams,
}: PageProps<"/dev/equipe">) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;
  const empty =
    (Array.isArray(params.vue) ? params.vue[0] : params.vue) === "vide";
  const counts = {
    quotes: 0,
    messages: 0,
    deliveries: 0,
    toPrepare: 0,
    enRoute: 0,
    whatsapp: 2,
  };

  return (
    <AdminShell
      groups={buildAdminNav(counts)}
      alerts={buildAdminAlerts(counts)}
      mode="live"
      activePath="/admin/equipe"
      admin={{ name: "Aïssata Ouédraogo", email: "aissata@exemple.com" }}
      signOutAction={noopSignOut}
    >
      <AdminHeader
        title="Équipe"
        subtitle="Vos assistants : ce qu'ils ont créé et relancé. Fixture — fausses données."
      />
      <div className="flex flex-col gap-6">
        {empty ? (
          <Panel>
            <EmptyState
              icon={<IconGroupe />}
              title="Aucun assistant pour l'instant"
              description="Ajoutez une personne ci-dessous : elle pourra relancer les clients et créer des commandes manuelles, sans rien voir d'autre."
            />
          </Panel>
        ) : (
          ASSISTANTS.map((assistant) => (
            <AssistantCard key={assistant.id} assistant={assistant} now={NOW} />
          ))
        )}
        <Panel title="Ajouter un assistant">
          <AddAssistantForm />
        </Panel>
      </div>
    </AdminShell>
  );
}
