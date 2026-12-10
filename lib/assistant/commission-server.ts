import "server-only";
import { prisma } from "@/lib/prisma/client";
import { actorLabel } from "@/lib/admin/audit";
import { cleanReason, isGoodReason } from "@/lib/stock/rules";
import {
  MAX_PAYOUT,
  PAYOUT_METHODS,
  buildLines,
  buildStatement,
  isCalendarDay,
  rateAt,
  upcomingCommission,
  validationNote,
  type AssistantValidation,
  type CommissionPayout,
  type RateStep,
  type Statement,
  type StatementLine,
} from "./commission";

type Db = Pick<
  typeof prisma,
  | "order"
  | "whatsappClient"
  | "commissionRate"
  | "commissionPayout"
  | "profile"
  | "adminAuditLog"
>;

/** Statut du paiement écrit par « Le client a payé » (voir lib/actions/assistant/payment.ts). */
const ASSISTANT_PAYMENT_STATUS = "validated_by_assistant";

/**
 * Les ventes dont le paiement a été noté à la main par un assistant : lesquelles, par qui, avec quel
 * motif. Le statut du paiement (écrit dans la même transaction que la validation) fait foi ; le journal
 * d'audit dit qui et pourquoi.
 */
async function assistantValidations(
  db: Db,
  assistantId: string,
  orderIds: string[],
): Promise<Map<string, AssistantValidation>> {
  if (orderIds.length === 0) return new Map();
  const logs = await db.adminAuditLog.findMany({
    where: { action: "order.assistant_paid", entityId: { in: orderIds } },
    select: { entityId: true, adminId: true, summary: true },
    orderBy: { createdAt: "asc" },
  });
  const byOrder = new Map(logs.map((log) => [log.entityId, log]));
  return new Map(
    orderIds.map((id) => {
      const log = byOrder.get(id);
      return [
        id,
        {
          byThisAssistant: log ? log.adminId === assistantId : false,
          note: validationNote(log?.summary),
        },
      ];
    }),
  );
}

export type CommissionData = {
  steps: RateStep[];
  /** Taux en vigueur aujourd'hui, en points de base. */
  currentRateBp: number;
  lines: StatementLine[];
  payouts: CommissionPayout[];
  statement: Statement;
  upcoming: { count: number; amount: number; commission: number };
};

/**
 * Tout ce qu'il faut pour afficher la commission d'UN assistant. Chaque lecture est filtrée par son
 * identifiant DANS la requête : un assistant ne voit jamais la commission d'un autre.
 */
export async function loadCommission(
  assistantId: string,
  now: Date = new Date(),
  db: Db = prisma,
): Promise<CommissionData> {
  const [orders, clients, rates, payouts] = await Promise.all([
    db.order.findMany({
      where: { createdById: assistantId },
      select: {
        id: true,
        amount: true,
        status: true,
        createdAt: true,
        paidAt: true,
        product: { select: { name: true } },
        service: { select: { name: true } },
        profile: { select: { name: true } },
        payments: {
          where: { status: ASSISTANT_PAYMENT_STATUS },
          select: { id: true },
        },
      },
      take: 5000,
    }),
    db.whatsappClient.findMany({
      where: { createdById: assistantId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        serviceName: true,
        amountPaid: true,
        servedOn: true,
        archivedAt: true,
      },
      take: 5000,
    }),
    db.commissionRate.findMany({
      where: { assistantId },
      orderBy: { effectiveFrom: "asc" },
    }),
    db.commissionPayout.findMany({
      where: { assistantId },
      orderBy: { paidOn: "desc" },
      take: 500,
    }),
  ]);

  const steps: RateStep[] = rates.map((rate) => ({
    effectiveFrom: rate.effectiveFrom.toISOString().slice(0, 10),
    rateBp: rate.rateBp,
  }));
  const validations = await assistantValidations(
    db,
    assistantId,
    orders
      .filter((order) => order.payments.length > 0)
      .map((order) => order.id),
  );
  const commissionOrders = orders.map((order) => ({
    id: order.id,
    amount: order.amount,
    status: order.status,
    createdAt: order.createdAt,
    paidAt: order.paidAt,
    clientName: order.profile.name,
    productName: order.product?.name ?? order.service?.name ?? "Commande",
    validation: validations.get(order.id) ?? null,
  }));
  const lines = buildLines(commissionOrders, clients, steps);
  const payoutViews: CommissionPayout[] = payouts.map((payout) => ({
    id: payout.id,
    amount: payout.amount,
    paidOn: payout.paidOn,
    method: payout.method,
    note: payout.note,
    voidedAt: payout.voidedAt,
    voidReason: payout.voidReason,
  }));
  const today = now.toISOString().slice(0, 10);
  return {
    steps,
    currentRateBp: rateAt(steps, today),
    lines,
    payouts: payoutViews,
    statement: buildStatement(lines, payoutViews, now),
    upcoming: upcomingCommission(commissionOrders, steps, today),
  };
}

/* ------------------------------------------------------------------ propriétaire */

export type Admin = { id: string; email?: string | null; name?: string | null };

export type Failure = {
  ok: false;
  code: "invalid" | "not_found";
  message: string;
};

async function assistantExists(db: Db, assistantId: string): Promise<boolean> {
  const profile = await db.profile.findUnique({
    where: { id: assistantId },
    select: { role: true },
  });
  return profile?.role === "ASSISTANT";
}

/**
 * Fixe un taux à partir d'une date. Un nouveau taux AJOUTE une étape : le passé n'est jamais réécrit.
 * Redéfinir la même date corrige l'étape (le journal d'audit garde la trace côté action).
 */
export async function setCommissionRate(
  admin: Admin,
  assistantId: string,
  rateBp: number,
  effectiveFrom: string,
  db: Db = prisma,
): Promise<{ ok: true } | Failure> {
  if (!Number.isInteger(rateBp) || rateBp < 0 || rateBp > 10_000) {
    return {
      ok: false,
      code: "invalid",
      message: "Le taux doit être compris entre 0 et 100 %.",
    };
  }
  if (!isCalendarDay(effectiveFrom)) {
    return {
      ok: false,
      code: "invalid",
      message: "Indiquez une date d'effet valide.",
    };
  }
  if (!(await assistantExists(db, assistantId))) {
    return { ok: false, code: "not_found", message: "Assistant introuvable." };
  }
  const date = new Date(`${effectiveFrom}T00:00:00.000Z`);
  await db.commissionRate.upsert({
    where: { assistantId_effectiveFrom: { assistantId, effectiveFrom: date } },
    create: {
      assistantId,
      rateBp,
      effectiveFrom: date,
      createdByLabel: actorLabel(admin),
    },
    update: { rateBp, createdByLabel: actorLabel(admin) },
  });
  return { ok: true };
}

export type PayoutInput = {
  amount: number;
  paidOn: string;
  method: string;
  note: string;
};

/** Enregistre un versement. Aucune limite au solde : un versement plus grand est une avance (affichée en négatif). */
export async function recordPayout(
  admin: Admin,
  assistantId: string,
  input: PayoutInput,
  today: string,
  db: Db = prisma,
): Promise<{ ok: true; id: string } | Failure> {
  if (!Number.isInteger(input.amount) || input.amount < 1) {
    return {
      ok: false,
      code: "invalid",
      message: "Indiquez un montant supérieur à zéro.",
    };
  }
  if (input.amount > MAX_PAYOUT)
    return {
      ok: false,
      code: "invalid",
      message: "Ce montant est trop élevé : vérifiez-le.",
    };
  if (!isCalendarDay(input.paidOn) || input.paidOn > today) {
    return {
      ok: false,
      code: "invalid",
      message: "Indiquez la date du versement (pas dans le futur).",
    };
  }
  if (!(PAYOUT_METHODS as readonly string[]).includes(input.method)) {
    return {
      ok: false,
      code: "invalid",
      message: "Choisissez le mode de versement.",
    };
  }
  if (!(await assistantExists(db, assistantId))) {
    return { ok: false, code: "not_found", message: "Assistant introuvable." };
  }
  const row = await db.commissionPayout.create({
    data: {
      assistantId,
      amount: input.amount,
      paidOn: new Date(`${input.paidOn}T00:00:00.000Z`),
      method: input.method,
      note: input.note.replace(/\s+/g, " ").trim().slice(0, 300) || null,
      createdByLabel: actorLabel(admin),
    },
  });
  return { ok: true, id: row.id };
}

/** Annule un versement (jamais supprimé) : motif obligatoire, trace conservée. */
export async function voidPayout(
  admin: Admin,
  payoutId: string,
  reason: string,
  db: Db = prisma,
  now: Date = new Date(),
): Promise<{ ok: true; assistantId: string } | Failure> {
  if (!isGoodReason(reason))
    return {
      ok: false,
      code: "invalid",
      message: "Indiquez un motif (5 caractères minimum).",
    };
  const current = await db.commissionPayout.findUnique({
    where: { id: payoutId },
  });
  if (!current)
    return { ok: false, code: "not_found", message: "Versement introuvable." };
  if (current.voidedAt) return { ok: true, assistantId: current.assistantId };
  await db.commissionPayout.update({
    where: { id: payoutId },
    data: {
      voidedAt: now,
      voidReason: cleanReason(reason),
      voidedByLabel: actorLabel(admin),
    },
  });
  return { ok: true, assistantId: current.assistantId };
}
