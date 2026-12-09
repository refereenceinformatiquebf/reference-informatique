import type { AdminAlert, AdminNavGroup } from "@/lib/admin/nav";

/** Menu de l'assistant : trois entrées, rien d'autre (aucun lien vers /admin). */
export function buildAssistantNav(followUps: number): AdminNavGroup[] {
  return [
    {
      title: "Mon travail",
      items: [
        {
          href: "/assistant",
          label: "À relancer",
          icon: "relances",
          exact: true,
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
          href: "/assistant",
          icon: "relances",
        },
      ]
    : [];
}
