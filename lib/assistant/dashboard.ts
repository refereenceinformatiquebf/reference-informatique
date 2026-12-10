/**
 * Tableau de bord de l'assistant : calculs PURS (aucune base, aucune session), donc testables à
 * eux seuls. L'assistant ne voit QUE ce qui est à lui : ses commandes manuelles, ses fiches
 * « Clients WhatsApp » et les relances qu'il note. Aucune vente de la boutique des autres.
 *
 * Règles de comptage (à ne pas défaire sans accord, voir PROMPTS-CLIENTS-WHATSAPP.md, D13 à D17) :
 *  - chiffre d'affaires « commandes manuelles » : commandes qu'il a créées, PAYÉES, comptées à
 *    leur date de paiement (jamais les en attente, échouées, annulées ni remboursées) ;
 *  - chiffre d'affaires « WhatsApp » : montants déclarés sur ses fiches non archivées, comptés à la
 *    date du paiement saisie sur la fiche ;
 *  - total = les deux (aucune des deux sources ne recoupe l'autre) ;
 *  - « payées après relance » est un INDICATEUR de suivi : il n'est jamais ajouté au total (une
 *    commande relancée peut être l'une de ses commandes manuelles : double comptage) ;
 *  - jours calendaires en heure du Burkina Faso, qui est aussi l'heure UTC (lib/format.ts).
 */
import { trendOf, type Trend } from "@/lib/admin/dashboard-math";
import { startOfDayUtc } from "@/lib/team/summary";

const DAY_MS = 24 * 60 * 60 * 1000;

/* ------------------------------------------------------------------ périodes */

export const PERIODS = [
  { key: "1", days: 1, label: "Aujourd'hui", compared: "par rapport à hier" },
  {
    key: "7",
    days: 7,
    label: "7 jours",
    compared: "par rapport aux 7 jours précédents",
  },
  {
    key: "30",
    days: 30,
    label: "30 jours",
    compared: "par rapport aux 30 jours précédents",
  },
  {
    key: "90",
    days: 90,
    label: "90 jours",
    compared: "par rapport aux 90 jours précédents",
  },
] as const;

export type Period = (typeof PERIODS)[number];
export const DEFAULT_PERIOD: Period = PERIODS[2];

/** Période demandée dans l'adresse (« ?periode=7 ») ; toute valeur inattendue = 30 jours. */
export function parsePeriod(raw: string | string[] | undefined): Period {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return PERIODS.find((period) => period.key === value) ?? DEFAULT_PERIOD;
}

export const addDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * DAY_MS);

/**
 * Fenêtre de calcul : `days` jours calendaires finissant aujourd'hui (inclus). `from` est inclus,
 * `end` (début de demain) est exclu ; `prevFrom` ouvre la période précédente de même durée.
 */
export function windowFor(days: number, now: Date) {
  const end = addDays(startOfDayUtc(now), 1);
  const from = addDays(end, -days);
  return { from, end, prevFrom: addDays(from, -days) };
}

const within = (date: Date, from: Date, end: Date) =>
  date.getTime() >= from.getTime() && date.getTime() < end.getTime();

/* ------------------------------------------------------------------ entrées */

export type DashboardOrder = {
  amount: number;
  status: "EN_ATTENTE" | "PAYE" | "ECHOUE" | "ANNULE" | "REMBOURSE";
  createdAt: Date;
  paidAt: Date | null;
};

export type DashboardClient = {
  amountPaid: number | null;
  servedOn: Date;
  createdAt: Date;
  archivedAt: Date | null;
  email: string | null;
  receiptNumber: string | null;
};

/** Une relance notée par l'assistant sur une commande. */
export type DashboardChase = { orderId: string; at: Date };

/** Commande qu'il a relancée (pour savoir si elle a ensuite été payée). */
export type DashboardChasedOrder = {
  id: string;
  amount: number;
  status: DashboardOrder["status"];
  paidAt: Date | null;
};

/** Commande à relancer en ce moment (la liste « À relancer »). */
export type DashboardFollowUp = { lastChaseAt: Date | null };

export type DashboardInput = {
  now: Date;
  days: number;
  orders: readonly DashboardOrder[];
  clients: readonly DashboardClient[];
  chases: readonly DashboardChase[];
  chasedOrders: readonly DashboardChasedOrder[];
  followUps: readonly DashboardFollowUp[];
};

/* ------------------------------------------------------------------ sorties */

export type Pair = { current: number; previous: number; trend: Trend | null };

export type ChartBucket = {
  /** Début du jour (ou du groupe de jours), AAAA-MM-JJ. */
  date: string;
  /** Dernier jour du groupe (égal à `date` pour un groupe d'un jour). */
  lastDate: string;
  manual: number;
  whatsapp: number;
};

export type AssistantDashboard = {
  period: { days: number; from: string; to: string };
  revenue: { total: Pair; manual: Pair; whatsapp: Pair };
  orders: {
    created: Pair;
    paid: number;
    /** En attente ou échouées, toutes dates : le paiement reste à confirmer. */
    waiting: number;
    waitingAmount: number;
  };
  clients: {
    registered: Pair;
    withEmail: number;
    receipts: number;
  };
  followUps: {
    due: number;
    neverChased: number;
    /** À traiter aujourd'hui : jamais relancées, ou pas relancées depuis 24 h. */
    toDo: number;
    chasedToday: number;
    /** Part de « relancées aujourd'hui » sur (relancées + à traiter), en %, ou null s'il n'y a rien. */
    progress: number | null;
    chased: Pair;
    recoveredCount: number;
    recoveredAmount: number;
    /** Part des commandes relancées dans la période qui ont ensuite été payées, en %, ou null. */
    successRate: number | null;
  };
  chart: ChartBucket[];
};

const iso = (date: Date) => date.toISOString().slice(0, 10);

function pair(current: number, previous: number, compared: string): Pair {
  return { current, previous, trend: trendOf(current, previous, compared) };
}

/** Taille des groupes du graphique : un jour jusqu'à 30 jours, trois jours pour 90 jours. */
export const bucketSize = (days: number) => Math.max(1, Math.ceil(days / 30));

/** Jour d'imputation d'une commande payée : sa date de paiement (la création si elle manque). */
const paidDay = (order: DashboardOrder) => order.paidAt ?? order.createdAt;

export function buildAssistantDashboard(
  input: DashboardInput,
): AssistantDashboard {
  const { now, days } = input;
  const { from, end, prevFrom } = windowFor(days, now);
  const compared =
    PERIODS.find((period) => period.days === days)?.compared ??
    `par rapport aux ${days} jours précédents`;

  const paidOrders = input.orders.filter((order) => order.status === "PAYE");
  const liveClients = input.clients.filter(
    (client) => !client.archivedAt && (client.amountPaid ?? 0) > 0,
  );

  const manualIn = (a: Date, b: Date) =>
    paidOrders
      .filter((order) => within(paidDay(order), a, b))
      .reduce((sum, order) => sum + order.amount, 0);
  const whatsappIn = (a: Date, b: Date) =>
    liveClients
      .filter((client) => within(client.servedOn, a, b))
      .reduce((sum, client) => sum + (client.amountPaid ?? 0), 0);

  const manual = pair(manualIn(from, end), manualIn(prevFrom, from), compared);
  const whatsapp = pair(
    whatsappIn(from, end),
    whatsappIn(prevFrom, from),
    compared,
  );
  const total = pair(
    manual.current + whatsapp.current,
    manual.previous + whatsapp.previous,
    compared,
  );

  const createdIn = (a: Date, b: Date) =>
    input.orders.filter(
      (order) => order.status !== "ANNULE" && within(order.createdAt, a, b),
    ).length;
  const waitingOrders = input.orders.filter(
    (order) => order.status === "EN_ATTENTE" || order.status === "ECHOUE",
  );

  const activeClients = input.clients.filter((client) => !client.archivedAt);
  const registeredIn = (a: Date, b: Date) =>
    activeClients.filter((client) => within(client.createdAt, a, b)).length;
  const clientsInWindow = activeClients.filter((client) =>
    within(client.createdAt, from, end),
  );

  /* --- relances --- */
  const todayStart = startOfDayUtc(now);
  const distinct = (chases: readonly DashboardChase[], a: Date, b: Date) =>
    new Set(
      chases
        .filter((chase) => within(chase.at, a, b))
        .map((chase) => chase.orderId),
    );
  const chasedToday = distinct(input.chases, todayStart, end).size;
  const toDo = input.followUps.filter(
    (followUp) =>
      !followUp.lastChaseAt ||
      now.getTime() - followUp.lastChaseAt.getTime() >= DAY_MS,
  ).length;

  const chasedNow = distinct(input.chases, from, end);
  const orderById = new Map(
    input.chasedOrders.map((order) => [order.id, order]),
  );
  let recoveredCount = 0;
  let recoveredAmount = 0;
  for (const orderId of chasedNow) {
    const order = orderById.get(orderId);
    if (!order || order.status !== "PAYE" || !order.paidAt) continue;
    const firstChase = Math.min(
      ...input.chases
        .filter(
          (chase) => chase.orderId === orderId && within(chase.at, from, end),
        )
        .map((chase) => chase.at.getTime()),
    );
    // « Payée APRÈS la relance » : une commande déjà payée au moment de la relance ne compte pas.
    if (order.paidAt.getTime() >= firstChase) {
      recoveredCount += 1;
      recoveredAmount += order.amount;
    }
  }

  /* --- graphique --- */
  const size = bucketSize(days);
  const chart: ChartBucket[] = [];
  for (
    let start = from;
    start.getTime() < end.getTime();
    start = addDays(start, size)
  ) {
    const stop = addDays(start, size);
    chart.push({
      date: iso(start),
      lastDate: iso(addDays(stop, -1)),
      manual: manualIn(start, stop),
      whatsapp: whatsappIn(start, stop),
    });
  }

  return {
    period: { days, from: iso(from), to: iso(addDays(end, -1)) },
    revenue: { total, manual, whatsapp },
    orders: {
      created: pair(createdIn(from, end), createdIn(prevFrom, from), compared),
      paid: paidOrders.filter((order) => within(paidDay(order), from, end))
        .length,
      waiting: waitingOrders.length,
      waitingAmount: waitingOrders.reduce(
        (sum, order) => sum + order.amount,
        0,
      ),
    },
    clients: {
      registered: pair(
        registeredIn(from, end),
        registeredIn(prevFrom, from),
        compared,
      ),
      withEmail: clientsInWindow.filter((client) => client.email).length,
      receipts: clientsInWindow.filter((client) => client.receiptNumber).length,
    },
    followUps: {
      due: input.followUps.length,
      neverChased: input.followUps.filter((followUp) => !followUp.lastChaseAt)
        .length,
      toDo,
      chasedToday,
      progress:
        chasedToday + toDo === 0
          ? null
          : Math.round((chasedToday / (chasedToday + toDo)) * 100),
      chased: pair(
        chasedNow.size,
        distinct(input.chases, prevFrom, from).size,
        compared,
      ),
      recoveredCount,
      recoveredAmount,
      successRate:
        chasedNow.size === 0
          ? null
          : Math.round((recoveredCount / chasedNow.size) * 100),
    },
    chart,
  };
}
