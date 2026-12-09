/**
 * Activité d'un assistant, vue par le propriétaire : calculs PURS (aucune base) pour
 * rester testables. « Aujourd'hui » se compte en heure du Burkina Faso, qui est aussi
 * l'heure UTC (voir lib/format.ts).
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export type CountedOrder = {
  createdAt: Date;
  status: "EN_ATTENTE" | "PAYE" | "ECHOUE" | "ANNULE" | "REMBOURSE";
  amount: number;
};

export type OrderActivity = {
  total: number;
  today: number;
  last7Days: number;
  last30Days: number;
  paid: number;
  /** En attente ou échouées : le paiement reste à confirmer. */
  waiting: number;
  /** Somme des commandes créées (tous statuts sauf annulées). */
  amountCreated: number;
  /** Somme des commandes créées puis payées. */
  amountPaid: number;
};

export function startOfDayUtc(now: Date): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

export function summarizeOrders(
  orders: readonly CountedOrder[],
  now: Date,
): OrderActivity {
  const startToday = startOfDayUtc(now).getTime();
  const since7 = now.getTime() - 7 * DAY_MS;
  const since30 = now.getTime() - 30 * DAY_MS;
  const result: OrderActivity = {
    total: 0,
    today: 0,
    last7Days: 0,
    last30Days: 0,
    paid: 0,
    waiting: 0,
    amountCreated: 0,
    amountPaid: 0,
  };
  for (const order of orders) {
    const created = order.createdAt.getTime();
    result.total += 1;
    if (created >= startToday) result.today += 1;
    if (created >= since7) result.last7Days += 1;
    if (created >= since30) result.last30Days += 1;
    if (order.status === "PAYE") {
      result.paid += 1;
      result.amountPaid += order.amount;
    }
    if (order.status === "EN_ATTENTE" || order.status === "ECHOUE") {
      result.waiting += 1;
    }
    if (order.status !== "ANNULE") result.amountCreated += order.amount;
  }
  return result;
}

export type ChaseActivity = {
  total: number;
  today: number;
  last7Days: number;
  last30Days: number;
};

export function summarizeDates(
  dates: readonly Date[],
  now: Date,
): ChaseActivity {
  const startToday = startOfDayUtc(now).getTime();
  const since7 = now.getTime() - 7 * DAY_MS;
  const since30 = now.getTime() - 30 * DAY_MS;
  let today = 0;
  let last7Days = 0;
  let last30Days = 0;
  for (const date of dates) {
    const time = date.getTime();
    if (time >= startToday) today += 1;
    if (time >= since7) last7Days += 1;
    if (time >= since30) last30Days += 1;
  }
  return { total: dates.length, today, last7Days, last30Days };
}

/** Dernière activité (commande créée ou relance notée), la plus récente. */
export function lastActivity(
  orderDates: readonly Date[],
  chaseDates: readonly Date[],
): Date | null {
  const all = [...orderDates, ...chaseDates];
  if (all.length === 0) return null;
  return new Date(Math.max(...all.map((date) => date.getTime())));
}
