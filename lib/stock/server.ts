import "server-only";
import { prisma } from "@/lib/prisma/client";
import { actorLabel } from "@/lib/admin/audit";
import { EVENT } from "@/lib/whatsapp-clients/rules";
import {
  KIND_LABELS,
  cleanReason,
  isGoodReason,
  maskValue,
  summarizeStock,
  type StockCounts,
  type StockKind,
  type StockStatus,
} from "./rules";

/**
 * Couche de données du stock « Licences et codes ». Le client de base est un PARAMÈTRE (les tests de
 * bout en bout y mettent une transaction annulée). Le tirage est ATOMIQUE : un verrou de ligne qui
 * saute les lignes déjà prises (FOR UPDATE SKIP LOCKED) garantit que deux envois simultanés ne
 * reçoivent jamais la même valeur. Un assistant ne lit et n'agit QUE sur ses propres envois.
 */

type Db = Pick<
  typeof prisma,
  "stockItem" | "whatsappClient" | "whatsappClientEvent" | "$queryRaw"
>;

export type StockActor = {
  id: string;
  email?: string | null;
  name?: string | null;
  role: "ADMIN" | "ASSISTANT";
};

export type StockItemView = {
  id: string;
  kind: StockKind;
  value: string;
  lot: string | null;
  status: StockStatus;
  receivedAt: Date;
  sentAt: Date | null;
  sentById: string | null;
  sentByLabel: string | null;
  clientName: string | null;
  clientPhone: string | null;
  whatsappClientId: string | null;
  note: string | null;
  withdrawnAt: Date | null;
  withdrawReason: string | null;
};

type Row = Omit<StockItemView, never> & { updatedAt?: Date };

function toView(row: Row): StockItemView {
  return {
    id: row.id,
    kind: row.kind,
    value: row.value,
    lot: row.lot,
    status: row.status,
    receivedAt: row.receivedAt,
    sentAt: row.sentAt,
    sentById: row.sentById,
    sentByLabel: row.sentByLabel,
    clientName: row.clientName,
    clientPhone: row.clientPhone,
    whatsappClientId: row.whatsappClientId,
    note: row.note,
    withdrawnAt: row.withdrawnAt,
    withdrawReason: row.withdrawReason,
  };
}

export type Failure = {
  ok: false;
  code: "empty" | "invalid" | "not_found" | "refused";
  message: string;
};

/* ------------------------------------------------------------------ import */

/** Ajoute des valeurs au stock. Une valeur déjà connue (même type) est ignorée, jamais écrasée. */
export async function importStock(
  items: readonly { kind: StockKind; value: string }[],
  lot: string | null,
  db: Db = prisma,
): Promise<{ added: number; ignored: number }> {
  if (items.length === 0) return { added: 0, ignored: 0 };
  // createMany donne le même received_at à tout le lot, et l'id est un UUID aléatoire : sans ce décalage
  // d'une milliseconde par valeur, le tirage (ORDER BY received_at, id) servirait le lot dans le désordre.
  const base = Date.now();
  const result = await db.stockItem.createMany({
    data: items.map((item, index) => ({
      kind: item.kind,
      value: item.value,
      lot,
      receivedAt: new Date(base + index),
    })),
    skipDuplicates: true,
  });
  return { added: result.count, ignored: items.length - result.count };
}

/* ------------------------------------------------------------------ lecture */

export async function getStockCounts(db: Db = prisma): Promise<StockCounts> {
  const rows = await db.stockItem.findMany({
    select: { kind: true, status: true },
    take: 20_000,
  });
  return summarizeStock(rows);
}

export type ItemFilters = {
  kind?: StockKind;
  status?: StockStatus;
  /** Administrateur seulement : les envois d'un assistant précis. */
  assistantId?: string;
  q?: string;
};

/** Valeurs du stock : l'administrateur voit tout ; l'assistant seulement SES envois. */
export async function listItems(
  actor: StockActor,
  filters: ItemFilters = {},
  db: Db = prisma,
): Promise<StockItemView[]> {
  const where: NonNullable<
    Parameters<Db["stockItem"]["findMany"]>[0]
  >["where"] = {};
  if (actor.role === "ASSISTANT") {
    where.sentById = actor.id;
    where.status = "ENVOYE";
  } else {
    if (filters.status) where.status = filters.status;
    if (filters.assistantId) where.sentById = filters.assistantId;
  }
  if (filters.kind) where.kind = filters.kind;
  const q = filters.q?.trim();
  if (q) {
    where.OR = [
      { clientName: { contains: q, mode: "insensitive" } },
      { clientPhone: { contains: q.replace(/\s/g, "") } },
      ...(actor.role === "ADMIN"
        ? [
            { value: { contains: q.toUpperCase() } },
            { lot: { contains: q, mode: "insensitive" as const } },
          ]
        : []),
    ];
  }
  const rows = await db.stockItem.findMany({
    where,
    orderBy: [
      { sentAt: { sort: "desc", nulls: "last" } },
      { receivedAt: "desc" },
    ],
    take: 1000,
  });
  return rows.map(toView);
}

/** Les valeurs envoyées à une fiche (l'assistant ne voit que les siennes). */
export async function itemsForClient(
  actor: StockActor,
  whatsappClientId: string,
  db: Db = prisma,
): Promise<StockItemView[]> {
  const rows = await db.stockItem.findMany({
    where: {
      whatsappClientId,
      ...(actor.role === "ASSISTANT" ? { sentById: actor.id } : {}),
    },
    orderBy: { sentAt: "desc" },
    take: 50,
  });
  return rows.map(toView);
}

/* ------------------------------------------------------------------ tirage */

export type DrawInput = {
  kind: StockKind;
  /** Facultatif : l'assistant peut simplement prendre la valeur et la donner lui-même au client. */
  clientName: string | null;
  clientPhone: string | null;
  /** Fiche « Clients WhatsApp » liée (l'assistant ne peut lier que SES fiches). */
  whatsappClientId?: string | null;
  note?: string | null;
};

/**
 * Prend la prochaine valeur disponible d'un type, pour un client précis ou non. Atomique : jamais deux
 * clients avec la même valeur, même en cas de double clic ou de deux assistants simultanés. La valeur
 * est de toute façon attribuée à l'assistant qui la prend (suivi du stock) ; le client est facultatif.
 */
export async function drawItem(
  actor: StockActor,
  input: DrawInput,
  db: Db = prisma,
): Promise<{ ok: true; item: StockItemView } | Failure> {
  const clientName =
    (input.clientName ?? "").replace(/\s+/g, " ").trim() || null;
  if (clientName !== null && clientName.length < 2) {
    return {
      ok: false,
      code: "invalid",
      message:
        "Le nom du client est trop court : donnez-le en entier, ou laissez le champ vide.",
    };
  }

  let whatsappClientId: string | null = null;
  if (input.whatsappClientId) {
    const fiche = await db.whatsappClient.findFirst({
      where: {
        id: input.whatsappClientId,
        ...(actor.role === "ASSISTANT" ? { createdById: actor.id } : {}),
      },
      select: { id: true },
    });
    // Fiche d'un autre assistant ou inexistante : même réponse, aucune fuite.
    if (!fiche)
      return {
        ok: false,
        code: "not_found",
        message: "Cette fiche est introuvable.",
      };
    whatsappClientId = fiche.id;
  }

  const label = actorLabel(actor);
  const rows = await db.$queryRaw<{ id: string }[]>`
    WITH picked AS (
      SELECT id FROM assistant_stock_items
      WHERE kind = ${input.kind}::"StockKind" AND status = 'DISPONIBLE'
      ORDER BY received_at ASC, id ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    UPDATE assistant_stock_items s
    SET status = 'ENVOYE', sent_at = now(), sent_by_id = ${actor.id}::uuid, sent_by_label = ${label},
        client_name = ${clientName}, client_phone = ${input.clientPhone}, whatsapp_client_id = ${whatsappClientId}::uuid,
        note = ${input.note ?? null}, updated_at = now()
    FROM picked
    WHERE s.id = picked.id
    RETURNING s.id`;
  if (!rows[0]) {
    return {
      ok: false,
      code: "empty",
      message: `Plus de ${KIND_LABELS[input.kind].short.toLowerCase()} en stock : prévenez le propriétaire.`,
    };
  }

  const row = await db.stockItem.findUniqueOrThrow({
    where: { id: rows[0].id },
  });
  if (whatsappClientId) {
    // L'historique de la fiche ne garde qu'une valeur masquée (décision D19).
    await db.whatsappClientEvent.create({
      data: {
        clientId: whatsappClientId,
        type: EVENT.STOCK_SENT,
        detail: `${KIND_LABELS[input.kind].short} ${maskValue(input.kind, row.value)}`,
        actorLabel: label,
      },
    });
  }
  return { ok: true, item: toView(row) };
}

/* ------------------------------------------------------------------ propriétaire */

async function load(db: Db, id: string): Promise<StockItemView | null> {
  const row = await db.stockItem.findUnique({ where: { id } });
  return row ? toView(row) : null;
}

/** Remet en stock une valeur envoyée ou retirée (administrateur seulement, avec un motif). */
export async function restockItem(
  actor: StockActor,
  id: string,
  reason: string,
  db: Db = prisma,
): Promise<{ ok: true; item: StockItemView } | Failure> {
  if (actor.role !== "ADMIN") {
    return {
      ok: false,
      code: "refused",
      message: "Seul l'administrateur remet une valeur en stock.",
    };
  }
  if (!isGoodReason(reason))
    return {
      ok: false,
      code: "invalid",
      message: "Indiquez un motif (5 caractères minimum).",
    };
  const current = await load(db, id);
  if (!current)
    return { ok: false, code: "not_found", message: "Valeur introuvable." };
  if (current.status === "DISPONIBLE") return { ok: true, item: current };
  const was = current.clientName ? ` (envoyée à ${current.clientName})` : "";
  const row = await db.stockItem.update({
    where: { id },
    data: {
      status: "DISPONIBLE",
      sentAt: null,
      sentById: null,
      sentByLabel: null,
      clientName: null,
      clientPhone: null,
      whatsappClientId: null,
      withdrawnAt: null,
      withdrawReason: null,
      note: `Remise en stock : ${cleanReason(reason)}${was}`.slice(0, 500),
    },
  });
  return { ok: true, item: toView(row) };
}

/** Retire une valeur défectueuse du stock (administrateur seulement, avec un motif). */
export async function withdrawItem(
  actor: StockActor,
  id: string,
  reason: string,
  db: Db = prisma,
  now: Date = new Date(),
): Promise<{ ok: true; item: StockItemView } | Failure> {
  if (actor.role !== "ADMIN") {
    return {
      ok: false,
      code: "refused",
      message: "Seul l'administrateur retire une valeur du stock.",
    };
  }
  if (!isGoodReason(reason))
    return {
      ok: false,
      code: "invalid",
      message: "Indiquez un motif (5 caractères minimum).",
    };
  const current = await load(db, id);
  if (!current)
    return { ok: false, code: "not_found", message: "Valeur introuvable." };
  if (current.status === "RETIRE") return { ok: true, item: current };
  const row = await db.stockItem.update({
    where: { id },
    data: {
      status: "RETIRE",
      withdrawnAt: now,
      withdrawReason: cleanReason(reason),
    },
  });
  return { ok: true, item: toView(row) };
}
