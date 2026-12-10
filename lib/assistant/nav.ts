import type { AdminAlert, AdminNavGroup } from "@/lib/admin/nav";
import { KIND_LABELS, type StockKind } from "@/lib/stock/rules";

/** Menu de l'assistant : neuf entrées en quatre blocs, rien d'autre (aucun lien vers l'administration). */
export function buildAssistantNav(
  followUps: number,
  lowStock: number = 0,
): AdminNavGroup[] {
  return [
    {
      title: "Pilotage",
      items: [
        {
          href: "/assistant",
          label: "Tableau de bord",
          icon: "tableau",
          exact: true,
        },
        {
          href: "/assistant/commission",
          label: "Ma commission",
          icon: "commission",
        },
        {
          href: "/assistant/disponibilite",
          label: "Disponibilité",
          icon: "disponibilite",
        },
      ],
    },
    {
      title: "Ventes",
      items: [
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
    {
      title: "Licences et codes",
      items: [
        {
          href: "/assistant/licences",
          label: "Distribuer",
          icon: "licences",
          badge: lowStock,
        },
      ],
    },
  ];
}

/** Cloche : seulement ce qui attend l'assistant (relances, stock de licences bas). */
export function buildAssistantAlerts(
  followUps: number,
  lowStock: { kind: StockKind; available: number; empty: boolean }[] = [],
): AdminAlert[] {
  const alerts: AdminAlert[] = [];
  if (followUps > 0) {
    alerts.push({
      key: "relances",
      label: "Commandes à relancer",
      detail: "Paiement non terminé depuis plus d'une heure",
      count: followUps,
      href: "/assistant/relances",
      icon: "relances",
    });
  }
  if (lowStock.length > 0) {
    alerts.push({
      key: "stock",
      label: "Stock de licences bas",
      detail: lowStock
        .map(
          (item) =>
            `${KIND_LABELS[item.kind].short} : ${item.empty ? "épuisé" : `${item.available} restant${item.available > 1 ? "s" : ""}`}`,
        )
        .join(" · "),
      count: lowStock.length,
      href: "/assistant/licences",
      icon: "licences",
    });
  }
  return alerts;
}
