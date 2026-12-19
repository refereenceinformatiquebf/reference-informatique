/**
 * Navigation de l'administration : données pures (aucun accès base, aucun
 * React) — le même découpage sert le menu latéral, la cloche « À traiter » et
 * la page de fixtures. Les icônes sont désignées par une clé (texte) : la
 * coque cliente les associe à leur dessin.
 */

export type AdminIconKey =
  | "tableau"
  | "commandes"
  | "clients"
  | "acces"
  | "licences"
  | "produits"
  | "services"
  | "temoignages"
  | "devis"
  | "messages"
  | "parametres"
  | "emails"
  | "journal"
  | "admins"
  | "securite"
  | "etat"
  | "livraison"
  | "whatsapp"
  | "attestations"
  | "equipe"
  | "relances"
  | "nouvelle"
  | "clientsWhatsapp"
  | "commission"
  | "disponibilite"
  | "modeTest";

export type AdminNavItem = {
  href: string;
  label: string;
  icon: AdminIconKey;
  /** Correspondance exacte (tableau de bord). */
  exact?: boolean;
  /** Pastille de comptage (à traiter). */
  badge?: number;
};

export type AdminNavGroup = { title: string; items: AdminNavItem[] };

/** Compteurs de l'administration (voir lib/admin/counts.ts). */
export type AdminCounts = {
  quotes: number;
  messages: number;
  /** Livraisons à préparer + en cours. */
  deliveries: number;
  toPrepare: number;
  enRoute: number;
  whatsapp: number;
};

export type AdminAlert = {
  key: string;
  label: string;
  detail: string;
  count: number;
  href: string;
  icon: AdminIconKey;
};

export function buildAdminNav(counts: AdminCounts): AdminNavGroup[] {
  return [
    {
      title: "Ventes",
      items: [
        {
          href: "/admin",
          label: "Tableau de bord",
          icon: "tableau",
          exact: true,
        },
        {
          href: "/admin/commandes",
          label: "Commandes",
          icon: "commandes",
          badge: counts.deliveries + counts.whatsapp,
        },
        { href: "/admin/clients", label: "Clients", icon: "clients" },
        { href: "/admin/acces", label: "Accès", icon: "acces" },
        {
          href: "/admin/attestations",
          label: "Attestations",
          icon: "attestations",
        },
        {
          href: "/admin/clients-whatsapp",
          label: "Clients WhatsApp",
          icon: "clientsWhatsapp",
        },
        { href: "/admin/licences", label: "Licences EDN", icon: "licences" },
        {
          href: "/admin/licences-assistant",
          label: "Licences et codes",
          icon: "acces",
        },
      ],
    },
    {
      title: "Catalogue",
      items: [
        { href: "/admin/produits", label: "Produits", icon: "produits" },
        { href: "/admin/services", label: "Services", icon: "services" },
        {
          href: "/admin/temoignages",
          label: "Témoignages",
          icon: "temoignages",
        },
      ],
    },
    {
      title: "Relation client",
      items: [
        {
          href: "/admin/devis",
          label: "Devis",
          icon: "devis",
          badge: counts.quotes,
        },
        {
          href: "/admin/messages",
          label: "Messages",
          icon: "messages",
          badge: counts.messages,
        },
      ],
    },
    {
      title: "Système",
      items: [
        { href: "/admin/parametres", label: "Paramètres", icon: "parametres" },
        { href: "/admin/emails", label: "E-mails envoyés", icon: "emails" },
        { href: "/admin/journal", label: "Journal d'audit", icon: "journal" },
        {
          href: "/admin/administrateurs",
          label: "Administrateurs",
          icon: "admins",
        },
        { href: "/admin/equipe", label: "Équipe", icon: "equipe" },
        { href: "/admin/securite", label: "Sécurité (2FA)", icon: "securite" },
        { href: "/admin/etat", label: "État du système", icon: "etat" },
        {
          href: "/admin/mode-test",
          label: "Mode test (Burkina)",
          icon: "modeTest",
        },
      ],
    },
  ];
}

/** Ce qui attend l'administrateur (cloche) : uniquement les lignes non vides. */
export function buildAdminAlerts(counts: AdminCounts): AdminAlert[] {
  const all: AdminAlert[] = [
    {
      key: "a-preparer",
      label: "Livraisons à préparer",
      detail: "Payées, pas encore envoyées au client",
      count: counts.toPrepare,
      href: "/admin/commandes?statut=PAYE&livraison=A_PREPARER",
      icon: "livraison",
    },
    {
      key: "en-livraison",
      label: "Livraisons en cours",
      detail: "Envoyées, en attente de confirmation",
      count: counts.enRoute,
      href: "/admin/commandes?statut=PAYE&livraison=EN_LIVRAISON",
      icon: "livraison",
    },
    {
      key: "whatsapp",
      label: "Commandes WhatsApp",
      detail: "Paiement à confirmer à la main",
      count: counts.whatsapp,
      href: "/admin/commandes?statut=EN_ATTENTE&canal=WHATSAPP",
      icon: "whatsapp",
    },
    {
      key: "devis",
      label: "Devis à traiter",
      detail: "Nouvelles demandes de devis",
      count: counts.quotes,
      href: "/admin/devis",
      icon: "devis",
    },
    {
      key: "messages",
      label: "Messages à lire",
      detail: "Formulaire de contact",
      count: counts.messages,
      href: "/admin/messages",
      icon: "messages",
    },
  ];
  return all.filter((alert) => alert.count > 0);
}

export function totalAlerts(alerts: AdminAlert[]) {
  return alerts.reduce((sum, alert) => sum + alert.count, 0);
}

/** Entrée de menu active : exacte, ou la page elle-même et ses sous-pages. */
export function isActiveNavItem(
  pathname: string,
  item: Pick<AdminNavItem, "href" | "exact">,
) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** « Aïssata Ouédraogo » → « AO » ; un e-mail → ses deux premières lettres. */
export function initialsOf(nameOrEmail: string) {
  const base = nameOrEmail.includes("@")
    ? nameOrEmail.split("@")[0]!
    : nameOrEmail;
  const words = base.split(/[\s._-]+/).filter(Boolean);
  const letters =
    words.length >= 2
      ? `${words[0]![0]}${words[1]![0]}`
      : (words[0] ?? "?").slice(0, 2);
  return letters.toLocaleUpperCase("fr-FR");
}

/**
 * Mode des paiements d'après le préfixe de la clé SasPay. Ne renvoie JAMAIS
 * la clé : seulement son type, pour la pastille LIVE / TEST.
 */
export type PaymentMode = "live" | "test" | "inconnu" | "absent";

export function paymentModeOf(key: string | undefined | null): PaymentMode {
  if (!key) return "absent";
  if (key.startsWith("sk_live_")) return "live";
  if (key.startsWith("sk_test_")) return "test";
  return "inconnu";
}
