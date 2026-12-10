/**
 * Commission d'un assistant : calculs PURS (aucune base, aucune session), testables à eux seuls.
 * Voir PROMPTS-ASSISTANT-PRO.md, décisions D14 à D17.
 *
 *  - taux en points de base (4000 = 40 %), avec historique : le taux d'une ligne est celui en vigueur à
 *    la date de la ligne, un changement de taux ne réécrit jamais le passé ;
 *  - base = son chiffre d'affaires (le même que le tableau de bord) : commandes manuelles PAYÉES
 *    (date de paiement) + montants de ses fiches WhatsApp non archivées (date du paiement saisie) ;
 *  - la commission est arrondie LIGNE PAR LIGNE : un relevé s'additionne exactement ;
 *  - une commande remboursée ou annulée sort de la base, une fiche archivée aussi ;
 *  - reste à verser = commission gagnée − versements non annulés (négatif = avance déjà versée).
 */

export type RateStep = { effectiveFrom: string; rateBp: number };

export const FULL_RATE_BP = 10_000;

/** « 40 % », « 37,5 % ». */
export function percentLabel(rateBp: number): string {
  const percent = rateBp / 100;
  return `${Number.isInteger(percent) ? percent : percent.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;
}

/** Taux en vigueur un jour donné (AAAA-MM-JJ) : celui de la dernière étape commencée, 0 avant la première. */
export function rateAt(steps: readonly RateStep[], day: string): number {
  let current = 0;
  let from = "";
  for (const step of steps) {
    if (step.effectiveFrom <= day && step.effectiveFrom >= from) {
      current = step.rateBp;
      from = step.effectiveFrom;
    }
  }
  return current;
}

/** Commission d'un montant, en F CFA entiers (la moitié arrondit vers le haut). */
export function commissionOf(amount: number, rateBp: number): number {
  return Math.round((amount * rateBp) / FULL_RATE_BP);
}

const day = (date: Date) => date.toISOString().slice(0, 10);
export const monthOf = (date: Date) => date.toISOString().slice(0, 7);

/* ------------------------------------------------------------------ entrées */

export type CommissionOrder = {
  id: string;
  amount: number;
  status: "EN_ATTENTE" | "PAYE" | "ECHOUE" | "ANNULE" | "REMBOURSE";
  createdAt: Date;
  paidAt: Date | null;
  clientName: string;
  productName: string;
  /** Paiement noté par un assistant (« Le client a payé »), s'il y a lieu. */
  validation?: AssistantValidation | null;
};

/**
 * Vente dont le paiement a été noté À LA MAIN par un assistant : ni confirmé en ligne, ni validé par
 * le propriétaire. Le propriétaire les repère pour les comparer avec son compte Mobile Money.
 */
export type AssistantValidation = {
  /** true : par l'assistant dont c'est le relevé ; false : par un autre assistant. */
  byThisAssistant: boolean;
  /** Ce qu'il a écrit : « Wave, référence 1234 ». */
  note: string | null;
};

/** Le motif tel que l'assistant l'a écrit, sans la phrase ajoutée par le journal d'audit. */
export function validationNote(
  summary: string | null | undefined,
): string | null {
  const note = (summary ?? "")
    .replace(/^Paiement confirmé par l'assistant\s*:\s*/, "")
    .trim();
  return note || null;
}

/** Combien de ventes de ces lignes ont été validées par cet assistant, et pour quel montant. */
export function selfValidatedTotals(lines: readonly StatementLine[]): {
  count: number;
  amount: number;
} {
  const mine = lines.filter((line) => line.validation?.byThisAssistant);
  return {
    count: mine.length,
    amount: mine.reduce((sum, line) => sum + line.amount, 0),
  };
}

export type CommissionClient = {
  id: string;
  firstName: string;
  lastName: string;
  serviceName: string;
  amountPaid: number | null;
  servedOn: Date;
  archivedAt: Date | null;
};

export type CommissionPayout = {
  id: string;
  amount: number;
  paidOn: Date;
  method: string | null;
  note: string | null;
  voidedAt: Date | null;
  voidReason: string | null;
};

export type StatementLine = {
  kind: "COMMANDE" | "WHATSAPP";
  /** Jour de la ligne (paiement), AAAA-MM-JJ. */
  date: string;
  month: string;
  ref: string;
  label: string;
  amount: number;
  rateBp: number;
  commission: number;
  /** Présent seulement si un assistant a noté lui-même le paiement. */
  validation?: AssistantValidation;
};

/** Toutes les lignes qui comptent, de la plus ancienne à la plus récente. */
export function buildLines(
  orders: readonly CommissionOrder[],
  clients: readonly CommissionClient[],
  steps: readonly RateStep[],
): StatementLine[] {
  const lines: StatementLine[] = [];
  for (const order of orders) {
    if (order.status !== "PAYE" || order.amount <= 0) continue;
    const date = day(order.paidAt ?? order.createdAt);
    const rateBp = rateAt(steps, date);
    lines.push({
      kind: "COMMANDE",
      date,
      month: date.slice(0, 7),
      ref: order.id.slice(0, 8).toUpperCase(),
      label: `${order.clientName} — ${order.productName}`,
      amount: order.amount,
      rateBp,
      commission: commissionOf(order.amount, rateBp),
      ...(order.validation ? { validation: order.validation } : {}),
    });
  }
  for (const client of clients) {
    if (client.archivedAt || !client.amountPaid || client.amountPaid <= 0)
      continue;
    const date = day(client.servedOn);
    const rateBp = rateAt(steps, date);
    lines.push({
      kind: "WHATSAPP",
      date,
      month: date.slice(0, 7),
      ref: client.id.slice(0, 8).toUpperCase(),
      label: `${client.firstName} ${client.lastName} — ${client.serviceName}`,
      amount: client.amountPaid,
      rateBp,
      commission: commissionOf(client.amountPaid, rateBp),
    });
  }
  return lines.sort(
    (a, b) => a.date.localeCompare(b.date) || a.ref.localeCompare(b.ref),
  );
}

/* ------------------------------------------------------------------ relevé */

export type MonthRow = {
  month: string;
  manual: number;
  whatsapp: number;
  base: number;
  commission: number;
  paid: number;
  /** Solde cumulé à la fin du mois : commission gagnée − versements depuis le début. */
  balance: number;
};

export type Statement = {
  months: MonthRow[];
  totals: {
    manual: number;
    whatsapp: number;
    base: number;
    commission: number;
    paid: number;
    balance: number;
  };
};

const nextMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
};

/** Relevé mois par mois, du premier mois d'activité au mois en cours, sans trou. */
export function buildStatement(
  lines: readonly StatementLine[],
  payouts: readonly CommissionPayout[],
  now: Date,
): Statement {
  const live = payouts.filter((payout) => !payout.voidedAt);
  const current = monthOf(now);
  const starts = [
    ...lines.map((l) => l.month),
    ...live.map((p) => monthOf(p.paidOn)),
  ].sort();
  const first = starts[0] ?? current;
  const last = [current, ...starts].sort().at(-1) ?? current;

  const months: MonthRow[] = [];
  let earned = 0;
  let paidCumul = 0;
  for (let month = first; month <= last; month = nextMonth(month)) {
    const mine = lines.filter((line) => line.month === month);
    const manual = mine
      .filter((l) => l.kind === "COMMANDE")
      .reduce((s, l) => s + l.amount, 0);
    const whatsapp = mine
      .filter((l) => l.kind === "WHATSAPP")
      .reduce((s, l) => s + l.amount, 0);
    const commission = mine.reduce((s, l) => s + l.commission, 0);
    const paid = live
      .filter((p) => monthOf(p.paidOn) === month)
      .reduce((s, p) => s + p.amount, 0);
    earned += commission;
    paidCumul += paid;
    months.push({
      month,
      manual,
      whatsapp,
      base: manual + whatsapp,
      commission,
      paid,
      balance: earned - paidCumul,
    });
  }
  const sum = (pick: (row: MonthRow) => number) =>
    months.reduce((s, row) => s + pick(row), 0);
  return {
    months,
    totals: {
      manual: sum((r) => r.manual),
      whatsapp: sum((r) => r.whatsapp),
      base: sum((r) => r.base),
      commission: sum((r) => r.commission),
      paid: sum((r) => r.paid),
      balance: sum((r) => r.commission) - sum((r) => r.paid),
    },
  };
}

/** Les lignes d'un mois (pour le détail et le PDF). */
export const linesOfMonth = (lines: readonly StatementLine[], month: string) =>
  lines.filter((line) => line.month === month);

/** Commission des lignes comprises dans [from, end) (jours AAAA-MM-JJ, `end` exclu) : tuiles du tableau de bord. */
export function commissionBetween(
  lines: readonly StatementLine[],
  from: string,
  end: string,
): number {
  return lines
    .filter((l) => l.date >= from && l.date < end)
    .reduce((s, l) => s + l.commission, 0);
}

/** « À venir » : commission des commandes manuelles encore en attente de paiement, au taux du jour. */
export function upcomingCommission(
  orders: readonly Pick<CommissionOrder, "amount" | "status">[],
  steps: readonly RateStep[],
  today: string,
): { count: number; amount: number; commission: number } {
  const waiting = orders.filter(
    (o) => (o.status === "EN_ATTENTE" || o.status === "ECHOUE") && o.amount > 0,
  );
  const rateBp = rateAt(steps, today);
  return {
    count: waiting.length,
    amount: waiting.reduce((s, o) => s + o.amount, 0),
    commission: waiting.reduce((s, o) => s + commissionOf(o.amount, rateBp), 0),
  };
}

/* ------------------------------------------------------------------ saisies du propriétaire */

export const PAYOUT_METHODS = [
  "Espèces",
  "Mobile Money",
  "Virement",
  "Autre",
] as const;
export const MAX_PAYOUT = 100_000_000;

export function isCalendarDay(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

/** Taux saisi en pourcentage (« 40 », « 37,5 ») → points de base ; null si hors de 0 à 100 %. */
export function parsePercent(raw: string): number | null {
  const cleaned = raw.trim().replace("%", "").replace(",", ".").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const bp = Math.round(Number(cleaned) * 100);
  return bp >= 0 && bp <= FULL_RATE_BP ? bp : null;
}

/** Mois demandé (« 2026-12 ») ; sinon le mois en cours. */
export function parseMonth(raw: string | undefined, now: Date): string {
  return raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : monthOf(now);
}

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * La ligne d'un mois du relevé ; si ce mois est hors du relevé (avant le début, ou mois à venir), une
 * ligne à zéro dont le solde est celui du dernier mois connu avant lui.
 */
export function rowForMonth(statement: Statement, month: string): MonthRow {
  const found = statement.months.find((row) => row.month === month);
  if (found) return found;
  const before = statement.months.filter((row) => row.month < month).at(-1);
  return {
    month,
    manual: 0,
    whatsapp: 0,
    base: 0,
    commission: 0,
    paid: 0,
    balance: before?.balance ?? 0,
  };
}
