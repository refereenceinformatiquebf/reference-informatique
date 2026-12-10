import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminHeader, ActionButton, Panel } from "@/components/admin/ui";
import { FollowUpNotices } from "@/components/assistant/follow-up-notices";
import { OrderCards } from "@/components/assistant/order-cards";
import { AssistantOrderForm } from "@/app/assistant/commandes/nouvelle/assistant-order-form";
import { IconPlus } from "@/components/icons";
import type { AssistantOrderRow } from "@/lib/assistant/queries";
import { buildAssistantAlerts, buildAssistantNav } from "@/lib/assistant/nav";

/**
 * Fixtures de l'espace assistant : fausses données, sans connexion. Exclue de la production.
 *
 *   /dev/assistant                 commandes à relancer (aussi ?avis=1 : paiements retirés / non vérifiés)
 *   /dev/assistant?vue=vide        rien à relancer
 *   /dev/assistant?vue=commandes   mes commandes
 *   /dev/assistant?vue=nouvelle    formulaire de création
 */
async function noopSignOut() {
  "use server";
}

const NOW = new Date("2026-12-10T12:00:00Z");
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);

const FOLLOW_UPS: AssistantOrderRow[] = [
  {
    id: "3f9a1c7b-1111-4222-8333-444455556666",
    ref: "3F9A1C7B",
    clientName: "Awa Ouédraogo",
    phone: "+226 70 12 34 56",
    productName: "Pack Activation Windows 10/11 + Office 365 à vie",
    quantity: 1,
    amount: 4000,
    status: "EN_ATTENTE",
    createdAt: ago(2),
    createdById: null,
    whatsappUrl: "https://wa.me/22670123456?text=Bonjour",
    lastChase: null,
    canEmailReminder: true,
  },
  {
    id: "7a2b9c1d-2222-4333-8444-555566667777",
    ref: "7A2B9C1D",
    clientName: "Aminata Fatoumata Rasmata Ouédraogo-Sawadogo",
    phone: "+226 76 00 00 00",
    productName:
      "Pack de Formations Complètes : Excel, Word, PowerPoint, Access et IA",
    quantity: 2,
    amount: 19800,
    status: "ECHOUE",
    createdAt: ago(30),
    createdById: null,
    whatsappUrl: "https://wa.me/22676000000?text=Bonjour",
    lastChase: { at: ago(5), by: "assistant@exemple.com" },
    canEmailReminder: false,
  },
  {
    id: "9c3d1e2f-3333-4444-8555-666677778888",
    ref: "9C3D1E2F",
    clientName: "Mamadou Traoré",
    phone: null,
    productName: "Pack Activation Office 2024 Mac à vie",
    quantity: 1,
    amount: 5000,
    status: "EN_ATTENTE",
    createdAt: ago(75),
    createdById: null,
    whatsappUrl: null,
    lastChase: null,
    canEmailReminder: true,
  },
];

const MINE: AssistantOrderRow[] = [
  {
    ...FOLLOW_UPS[0],
    id: "a1",
    ref: "A1B2C3D4",
    status: "EN_ATTENTE",
    createdById: "assistant-demo",
    canEmailReminder: false,
  },
  {
    ...FOLLOW_UPS[1],
    id: "a2",
    ref: "E5F6A7B8",
    status: "PAYE",
    createdById: "assistant-demo",
    whatsappUrl: null,
    lastChase: null,
    canEmailReminder: false,
  },
];

const PRODUCTS = [
  {
    slug: "windows",
    name: "Pack Activation Windows 10/11 + Office 365 à vie",
    price: 4000,
    physical: false,
  },
  {
    slug: "mac",
    name: "Pack Activation Office 2024 Mac à vie",
    price: 5000,
    physical: false,
  },
  {
    slug: "cle",
    name: "Pack de Formations Complètes (clé USB)",
    price: 9900,
    physical: true,
  },
];

export default async function AssistantFixturePage({
  searchParams,
}: PageProps<"/dev/assistant">) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;
  const view = Array.isArray(params.vue) ? params.vue[0] : params.vue;
  const count = view === "vide" ? 0 : FOLLOW_UPS.length;

  return (
    <AdminShell
      space="assistant"
      groups={buildAssistantNav(count)}
      alerts={buildAssistantAlerts(count)}
      mode="absent"
      activePath={
        view === "commandes"
          ? "/assistant/commandes"
          : view === "nouvelle"
            ? "/assistant/commandes/nouvelle"
            : "/assistant"
      }
      admin={{ name: "Issa Sawadogo", email: "issa@exemple.com" }}
      signOutAction={noopSignOut}
    >
      {view === "commandes" ? (
        <>
          <AdminHeader
            title="Mes commandes"
            subtitle="2 commandes créées : 1 payée, 1 en attente de paiement."
            actions={
              <ActionButton href="#" variant="primary" icon={<IconPlus />}>
                Nouvelle commande
              </ActionButton>
            }
          />
          <OrderCards
            rows={MINE}
            chaseActions={false}
            assistantId="assistant-demo"
            now={NOW}
            empty={{ title: "Aucune commande créée", description: "" }}
          />
        </>
      ) : view === "nouvelle" ? (
        <>
          <AdminHeader
            back={{ href: "?vue=commandes", label: "Mes commandes" }}
            title="Nouvelle commande"
            subtitle="Pour un client qui paie en direct. La commande reste « en attente de paiement » : dès qu'il vous a payé, cliquez sur « Le client a payé » dans « Mes commandes »."
          />
          <Panel className="max-w-3xl">
            <AssistantOrderForm products={PRODUCTS} />
          </Panel>
        </>
      ) : (
        <>
          <AdminHeader
            title="Commandes à relancer"
            subtitle="Paiements non terminés depuis au moins 1 heure, à partir du 10 décembre 2026."
          />
          {params.avis ? (
            <FollowUpNotices recovered={2} unverified={1} />
          ) : null}
          <OrderCards
            rows={view === "vide" ? [] : FOLLOW_UPS}
            chaseActions
            now={NOW}
            empty={{
              title: "Rien à relancer pour l'instant",
              description:
                "Les commandes dont le paiement n'est pas terminé apparaissent ici au bout d'une heure.",
            }}
          />
        </>
      )}
    </AdminShell>
  );
}
