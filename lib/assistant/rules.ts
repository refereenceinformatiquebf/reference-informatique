/**
 * Règles de l'assistant (mini-administrateur). Pures : aucune base, aucune session.
 * Voir PROMPTS-ATTESTATIONS-RECUS-ASSISTANT.md, décisions D6 à D10.
 */

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Une commande est « à relancer » au bout d'une heure : avant, le client est peut-être encore en train de payer. */
export const FOLLOW_UP_MIN_AGE_HOURS = 1;
/** Au-delà de deux semaines, une commande abandonnée ne se relance plus (l'administration la montre toujours). */
export const FOLLOW_UP_MAX_AGE_DAYS = 14;
export const FOLLOW_UP_STATUSES = ["EN_ATTENTE", "ECHOUE"] as const;
export type FollowUpStatus = (typeof FOLLOW_UP_STATUSES)[number];

/** Une relance notée il y a moins de ce délai n'est pas notée une seconde fois (double clic). */
export const CHASE_DEBOUNCE_MINUTES = 10;

/** Type d'événement enregistré dans l'historique de la commande quand l'assistant relance. */
export const CHASE_EVENT_TYPE = "RELANCE";

/**
 * Premier jour (inclus) où l'assistant voit des commandes à relancer : celles créées AVANT ne lui sont
 * jamais montrées (l'ancien stock de paniers abandonnés n'est pas à sa charge, il repart de zéro).
 * Le Burkina Faso est à l'heure UTC : le jour commence à 00:00 UTC.
 */
export const FOLLOW_UP_VISIBLE_FROM = new Date("2026-12-10T00:00:00.000Z");

/**
 * Bornes de dates de la liste : plus récente que `newerThan`, plus ancienne que `olderThan`.
 * `newerThan` est la plus récente de deux limites : quatorze jours en arrière, ou la veille du premier
 * jour visible (la comparaison est stricte, donc une commande créée pile à minuit est incluse).
 */
export function followUpWindow(
  now: Date,
  visibleFrom: Date = FOLLOW_UP_VISIBLE_FROM,
): {
  newerThan: Date;
  olderThan: Date;
} {
  const byAge = now.getTime() - FOLLOW_UP_MAX_AGE_DAYS * DAY_MS;
  const bySince = visibleFrom.getTime() - 1;
  return {
    newerThan: new Date(Math.max(byAge, bySince)),
    olderThan: new Date(now.getTime() - FOLLOW_UP_MIN_AGE_HOURS * HOUR_MS),
  };
}

/** Cette commande est-elle à relancer maintenant ? (La même règle que la requête SQL.) */
export function isFollowUpDue(
  order: { status: string; createdAt: Date },
  now: Date,
  visibleFrom: Date = FOLLOW_UP_VISIBLE_FROM,
): boolean {
  if (!(FOLLOW_UP_STATUSES as readonly string[]).includes(order.status)) {
    return false;
  }
  const { newerThan, olderThan } = followUpWindow(now, visibleFrom);
  const created = order.createdAt.getTime();
  return created > newerThan.getTime() && created <= olderThan.getTime();
}

/**
 * L'assistant peut-il noter que le client a payé cette commande ? Seulement si elle est encore
 * impayée, ET :
 *  - c'est lui qui l'a créée (le client paie avec lui : tout de suite, sans attendre une heure) ;
 *  - ou elle est dans sa liste « À relancer ».
 */
export function canAssistantMarkPaid(
  order: { status: string; createdAt: Date; createdById: string | null },
  assistantId: string,
  now: Date,
): boolean {
  if (!(FOLLOW_UP_STATUSES as readonly string[]).includes(order.status)) {
    return false;
  }
  return order.createdById === assistantId || isFollowUpDue(order, now);
}

export type ChaseInfo = { at: Date; by: string } | null;

/**
 * Ordre de la liste : les clients jamais relancés d'abord (les plus récents, donc les plus
 * « chauds »), puis ceux relancés depuis le plus longtemps. Ne modifie pas la liste reçue.
 */
export function sortFollowUps<
  T extends { createdAt: Date; lastChase: ChaseInfo },
>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    if (!a.lastChase && b.lastChase) return -1;
    if (a.lastChase && !b.lastChase) return 1;
    if (!a.lastChase && !b.lastChase) {
      return b.createdAt.getTime() - a.createdAt.getTime();
    }
    return a.lastChase!.at.getTime() - b.lastChase!.at.getTime();
  });
}

/** Une relance vient-elle déjà d'être notée ? */
export function chaseIsDuplicate(lastChaseAt: Date | null, now: Date): boolean {
  if (!lastChaseAt) return false;
  return (
    now.getTime() - lastChaseAt.getTime() < CHASE_DEBOUNCE_MINUTES * 60_000
  );
}

export type StaffRole = "ADMIN" | "ASSISTANT";

/**
 * Ce que chaque rôle peut faire à la création d'une commande manuelle.
 *  - L'administrateur peut valider le paiement tout de suite (il contrôle l'argent reçu).
 *  - L'assistant crée toujours une commande « en attente de paiement » : valider un paiement
 *    donne un accès, donc parfois une licence qui coûte au propriétaire (décision D8).
 *  - La commande de l'assistant est « silencieuse » : hors du rapport 9h/13h/19h du propriétaire,
 *    aucune alerte (décision D9).
 */
export function manualOrderPolicy(role: StaffRole): {
  canMarkPaid: boolean;
  silent: boolean;
} {
  return role === "ADMIN"
    ? { canMarkPaid: true, silent: false }
    : { canMarkPaid: false, silent: true };
}

/** Libellé de la dernière relance : « Relancé il y a 3 h par awa@… ». */
export function chaseSummary(
  chase: ChaseInfo,
  ago: (date: Date) => string,
): string | null {
  return chase ? `Relancé ${ago(chase.at)} par ${chase.by}` : null;
}
