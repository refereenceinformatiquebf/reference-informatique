import type { AdminAlert, AdminNavGroup } from "@/lib/admin/nav";

/** Menu de l'assistant : six entrées, rien d'autre (aucun lien vers l'administration). */
export function buildAssistantNav(followUps: number): AdminNavGroup[] {
  return [
    {
      title: "Mon travail",
      items: [
        {
          href: "/assistant",
          label: "Tableau de bord",
          icon: "tableau",
          exact: true,
        },
        {
          href: "/assistant/relances",
          label: "À relancer",
          icon: "relances",
          badge: followUps,
        },
        {
          href: "/assistant/commandes/nouvelle",
          label: "Nouvelle commande",
          icon: "nouvelle",
        },
        {
          href: "/assistant/commandes",
          label: "Mes commandes",
          icon: "commandes",
          exact: true,
        },
      ],
    },
    {
      title: "Clients WhatsApp",
      items: [
        {
          href: "/assistant/clients",
          label: "Mes clients",
          icon: "clientsWhatsapp",
          exact: true,
        },
        {
          href: "/assistant/clients/nouveau",
          label: "Nouveau client",
          icon: "nouvelle",
        },
      ],
    },
  ];
}

/** Cloche : seulement ce qui attend l'assistant. */
export function buildAssistantAlerts(followUps: number): AdminAlert[] {
  return followUps > 0
    ? [
        {
          key: "relances",
          label: "Commandes à relancer",
          detail: "Paiement non terminé depuis plus d'une heure",
          count: followUps,
          href: "/assistant/relances",
          icon: "relances",
        },
      ]
    : [];
}
