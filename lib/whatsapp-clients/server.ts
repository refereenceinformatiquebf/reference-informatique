import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma/client";
import { actorLabel } from "@/lib/admin/audit";
import { getLegalSettings } from "@/lib/settings";
import { SITE } from "@/lib/site";
import type { ReceiptData, ReceiptLegalInput } from "@/lib/receipts/model";
import { buildClientReceiptData } from "./receipt";
import {
  EDIT_LOCKED_MESSAGE,
  EMAIL_REFUSAL_MESSAGES,
  EMAIL_SETTING_KEY,
  RECEIPT_REFUSAL_MESSAGES,
  EVENT,
  canAccessClient,
  canDeleteClient,
  canEditClient,
  canSendEmail,
  findDuplicates,
  matchesQuery,
  receiptEligibility,
  receiptLockedChanges,
  type Actor,
  type ClientFilters,
  type ClientInput,
  type ClientView,
  type EmailRefusal,
  type EventType,
} from "./rules";

/**
 * Couche de données de la base « Clients WhatsApp ». Le client de base est un PARAMÈTRE (les
 * tests de bout en bout y mettent une transaction annulée). Règle d'or : toute lecture ou écriture
 * d'un assistant est filtrée par auteur DANS la requête elle-même, puis revérifiée par la règle
 * pure `canAccessClient` : un oubli d'un côté ne suffit jamais à exposer la fiche d'un autre.
 */

type Db = Pick<
  typeof prisma,
  "whatsappClient" | "whatsappClientEvent" | "siteSetting" | "$queryRaw"
>;

/** Qui agit : l'assistant ou l'administrateur (jamais un client). */
export type StaffActor = Actor & {
  role: "ADMIN" | "ASSISTANT";
  email?: string | null;
  name?: string | null;
};

export type ClientEventView = {
  id: string;
  type: string;
  detail: string | null;
  actorLabel: string | null;
  createdAt: Date;
};

export type Failure = {
  ok: false;
  code: "not_found" | "invalid" | "locked" | "refused" | "error";
  message: string;
};

const NOT_FOUND: Failure = {
  ok: false,
  code: "not_found",
  message: "Cette fiche est introuvable.",
};

/** Ligne de la table, telle que Prisma la renvoie (le champ `updatedAt` n'est pas exposé aux pages). */
type Row = Omit<ClientView, never> & { updatedAt?: Date };

export function toView(row: Row): ClientView {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    phone: row.phone,
    email: row.email,
    serviceName: row.serviceName,
    amountPaid: row.amountPaid,
    servedOn: row.servedOn,
    notes: row.notes,
    createdById: row.createdById,
    createdByLabel: row.createdByLabel,
    emailSentAt: row.emailSentAt,
    emailSendCount: row.emailSendCount,
    receiptNumber: row.receiptNumber,
    receiptIssuedAt: row.receiptIssuedAt,
    receiptEmailedAt: row.receiptEmailedAt,
    receiptEmailCount: row.receiptEmailCount,
    archivedAt: row.archivedAt,
    archiveReason: row.archiveReason,
    createdAt: row.createdAt,
  };
}

/** Filtre de portée : l'administrateur voit tout, l'assistant seulement ses fiches. */
function scope(actor: StaffActor): Prisma.WhatsappClientWhereInput {
  return actor.role === "ADMIN" ? {} : { createdById: actor.id };
}

function dayDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

async function addEvent(
  db: Db,
  clientId: string,
  type: EventType,
  detail: string | null,
  actor: StaffActor | null,
) {
  await db.whatsappClientEvent.create({
    data: {
      clientId,
      type,
      detail,
      actorLabel: actor ? actorLabel(actor) : null,
    },
  });
}

/** Une fiche, à condition que cet acteur ait le droit de la voir. */
async function loadOwned(
  db: Db,
  actor: StaffActor,
  id: string,
): Promise<ClientView | null> {
  const row = await db.whatsappClient.findFirst({
    where: { id, ...scope(actor) },
  });
  if (!row) return null;
  const view = toView(row);
  return canAccessClient(actor, view) ? view : null;
}

/* ------------------------------------------------------------------ lecture */

export type ListFilters = ClientFilters;

/** Plafond de lecture : bien au-delà de l'usage réel, il protège la mémoire du serveur. */
const LIST_CAP = 5000;

export async function listClients(
  actor: StaffActor,
  filters: ListFilters = {},
  db: Db = prisma,
  now: Date = new Date(),
): Promise<ClientView[]> {
  const where: Prisma.WhatsappClientWhereInput = { ...scope(actor) };
  if (actor.role === "ADMIN" && filters.assistantId) {
    where.createdById = filters.assistantId;
  }
  if (filters.service) where.serviceName = filters.service;
  if (filters.days && filters.days > 0) {
    where.createdAt = {
      gte: new Date(now.getTime() - filters.days * 86_400_000),
    };
  }
  if (filters.state === "archived") where.archivedAt = { not: null };
  else if (filters.state !== "all") where.archivedAt = null;

  const rows = await db.whatsappClient.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: LIST_CAP,
  });
  const views = rows.map(toView).filter((view) => canAccessClient(actor, view));
  const q = filters.q ?? "";
  return q.trim() ? views.filter((view) => matchesQuery(view, q)) : views;
}

export async function getClient(
  actor: StaffActor,
  id: string,
  db: Db = prisma,
): Promise<{ client: ClientView; events: ClientEventView[] } | null> {
  const client = await loadOwned(db, actor, id);
  if (!client) return null;
  const events = await db.whatsappClientEvent.findMany({
    where: { clientId: id },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      type: true,
      detail: true,
      actorLabel: true,
      createdAt: true,
    },
  });
  return { client, events };
}

/** Services déjà saisis par cet acteur (pour les suggestions de saisie). */
export async function usedServices(
  actor: StaffActor,
  db: Db = prisma,
): Promise<string[]> {
  const rows = await db.whatsappClient.findMany({
    where: scope(actor),
    select: { serviceName: true },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  return rows.map((row) => row.serviceName);
}

/** Assistants (et administrateurs) qui ont déjà enregistré des fiches : filtre de l'administration. */
export async function listAuthors(
  db: Db = prisma,
): Promise<{ id: string | null; label: string; count: number }[]> {
  const rows = await db.whatsappClient.findMany({
    select: { createdById: true, createdByLabel: true },
    take: LIST_CAP,
  });
  const byAuthor = new Map<
    string,
    { id: string | null; label: string; count: number }
  >();
  for (const row of rows) {
    const key = row.createdById ?? `label:${row.createdByLabel ?? ""}`;
    const entry = byAuthor.get(key) ?? {
      id: row.createdById,
      label: row.createdByLabel ?? "Auteur inconnu",
      count: 0,
    };
    entry.count += 1;
    byAuthor.set(key, entry);
  }
  return Array.from(byAuthor.values()).sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"),
  );
}

/* ------------------------------------------------------------------ écriture */

export type RegisterResult =
  | { ok: true; client: ClientView }
  | { ok: false; code: "duplicate"; duplicates: ClientView[] };

/**
 * Enregistre un client au nom de l'acteur. Un téléphone déjà enregistré (parmi les fiches que
 * l'acteur peut voir) est signalé et n'est enregistré que si `allowDuplicate` est vrai.
 */
export async function registerClient(
  actor: StaffActor,
  input: ClientInput,
  options: { allowDuplicate?: boolean } = {},
  db: Db = prisma,
): Promise<RegisterResult> {
  if (!options.allowDuplicate) {
    const sameDigits = await db.whatsappClient.findMany({
      where: {
        ...scope(actor),
        phone: { startsWith: input.phone.slice(0, 4) },
      },
      take: 50,
    });
    const duplicates = findDuplicates(
      sameDigits.map(toView).filter((v) => canAccessClient(actor, v)),
      input.phone,
    );
    if (duplicates.length > 0)
      return { ok: false, code: "duplicate", duplicates };
  }

  const row = await db.whatsappClient.create({
    data: {
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      email: input.email,
      serviceName: input.serviceName,
      amountPaid: input.amountPaid,
      servedOn: dayDate(input.servedOn),
      notes: input.notes,
      createdById: actor.id,
      createdByLabel: actorLabel(actor),
      events: {
        create: {
          type: EVENT.CREATED,
          detail: `${input.serviceName}${input.amountPaid ? ` · ${input.amountPaid} F CFA` : ""}`,
          actorLabel: actorLabel(actor),
        },
      },
    },
  });
  return { ok: true, client: toView(row) };
}

const FIELD_LABELS: [keyof ClientInput, string][] = [
  ["firstName", "prénom"],
  ["lastName", "nom"],
  ["phone", "téléphone"],
  ["email", "e-mail"],
  ["serviceName", "service"],
  ["amountPaid", "montant"],
  ["servedOn", "date"],
  ["notes", "note"],
];

/**
 * Corrige une fiche. Un changement d'e-mail remet l'état d'envoi à zéro (l'ancien e-mail est parti
 * ailleurs). L'assistant ne peut corriger une fiche que dans les 24 h qui suivent son enregistrement ;
 * l'administrateur, toujours.
 */
export async function updateClient(
  actor: StaffActor,
  id: string,
  input: ClientInput,
  db: Db = prisma,
  now: Date = new Date(),
): Promise<{ ok: true; client: ClientView; changed: string[] } | Failure> {
  const current = await loadOwned(db, actor, id);
  if (!current) return NOT_FOUND;
  if (!canEditClient(actor, current, now)) {
    return { ok: false, code: "locked", message: EDIT_LOCKED_MESSAGE };
  }
  if (current.archivedAt) {
    return {
      ok: false,
      code: "refused",
      message:
        "Cette fiche est archivée : rétablissez-la avant de la modifier.",
    };
  }
  const locked = receiptLockedChanges(current, {
    amountPaid: input.amountPaid,
    servedOn: input.servedOn,
    serviceName: input.serviceName,
  });
  if (locked.length > 0) {
    return {
      ok: false,
      code: "locked",
      message: `Un reçu (${current.receiptNumber}) a déjà été établi : ${locked.join(", ")} ne se modifie plus.`,
    };
  }

  const before: Record<string, unknown> = {
    firstName: current.firstName,
    lastName: current.lastName,
    phone: current.phone,
    email: current.email,
    serviceName: current.serviceName,
    amountPaid: current.amountPaid,
    servedOn: current.servedOn.toISOString().slice(0, 10),
    notes: current.notes,
  };
  const changed = FIELD_LABELS.filter(
    ([key]) => before[key] !== input[key],
  ).map(([, label]) => label);
  if (changed.length === 0) return { ok: true, client: current, changed };

  const emailChanged = current.email !== input.email;
  const row = await db.whatsappClient.update({
    where: { id },
    data: {
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      email: input.email,
      serviceName: input.serviceName,
      amountPaid: input.amountPaid,
      servedOn: dayDate(input.servedOn),
      notes: input.notes,
      ...(emailChanged ? { emailSentAt: null, emailSendCount: 0 } : {}),
    },
  });
  await addEvent(
    db,
    id,
    EVENT.UPDATED,
    `Modifié : ${changed.join(", ")}.`,
    actor,
  );
  return { ok: true, client: toView(row), changed };
}

/** Archive (avec motif) ou rétablit une fiche. L'assistant n'a pas d'autre moyen de « supprimer ». */
export async function setArchived(
  actor: StaffActor,
  id: string,
  archived: boolean,
  reason: string,
  db: Db = prisma,
  now: Date = new Date(),
): Promise<{ ok: true; client: ClientView } | Failure> {
  const current = await loadOwned(db, actor, id);
  if (!current) return NOT_FOUND;
  // Archiver ou rétablir change ce que comptent les chiffres : même fenêtre de 24 h que la correction.
  if (!canEditClient(actor, current, now)) {
    return { ok: false, code: "locked", message: EDIT_LOCKED_MESSAGE };
  }
  if (archived) {
    const cleaned = reason.replace(/\s+/g, " ").trim();
    if (cleaned.length < 3) {
      return {
        ok: false,
        code: "invalid",
        message: "Indiquez le motif de l'archivage.",
      };
    }
    if (current.archivedAt) return { ok: true, client: current };
    const row = await db.whatsappClient.update({
      where: { id },
      data: { archivedAt: now, archiveReason: cleaned.slice(0, 300) },
    });
    await addEvent(db, id, EVENT.ARCHIVED, cleaned.slice(0, 300), actor);
    return { ok: true, client: toView(row) };
  }
  if (!current.archivedAt) return { ok: true, client: current };
  const row = await db.whatsappClient.update({
    where: { id },
    data: { archivedAt: null, archiveReason: null },
  });
  await addEvent(db, id, EVENT.RESTORED, null, actor);
  return { ok: true, client: toView(row) };
}

/** Suppression définitive : l'administrateur seulement. */
export async function deleteClient(
  actor: StaffActor,
  id: string,
  db: Db = prisma,
): Promise<{ ok: true; deleted: ClientView } | Failure> {
  if (!canDeleteClient(actor)) {
    return {
      ok: false,
      code: "refused",
      message: "Seul l'administrateur supprime une fiche : archivez-la.",
    };
  }
  const current = await loadOwned(db, actor, id);
  if (!current) return NOT_FOUND;
  await db.whatsappClient.delete({ where: { id } });
  return { ok: true, deleted: current };
}

/** Un contact noté il y a moins de ce délai par la même personne n'est pas noté deux fois (double clic). */
const CONTACT_DEBOUNCE_MS = 10 * 60_000;

export type ContactChannel = "WhatsApp" | "Appel" | "E-mail";

/** « J'ai contacté le client » : note l'événement avec l'auteur (visible du propriétaire). */
export async function noteContact(
  actor: StaffActor,
  id: string,
  channel: ContactChannel,
  db: Db = prisma,
  now: Date = new Date(),
): Promise<{ ok: true; duplicate: boolean } | Failure> {
  const current = await loadOwned(db, actor, id);
  if (!current) return NOT_FOUND;
  const last = await db.whatsappClientEvent.findFirst({
    where: {
      clientId: id,
      type: EVENT.CONTACTED,
      actorLabel: actorLabel(actor),
    },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (last && now.getTime() - last.createdAt.getTime() < CONTACT_DEBOUNCE_MS) {
    return { ok: true, duplicate: true };
  }
  await addEvent(db, id, EVENT.CONTACTED, `Par ${channel}.`, actor);
  return { ok: true, duplicate: false };
}

/* ------------------------------------------------------------------ e-mail */

/** Interrupteur du propriétaire : l'e-mail automatique aux clients. ÉTEINT tant qu'il n'a pas validé le message. */
export async function getEmailsEnabled(db: Db = prisma): Promise<boolean> {
  const row = await db.siteSetting.findUnique({
    where: { key: EMAIL_SETTING_KEY },
  });
  return row?.value === true;
}

export async function setEmailsEnabled(
  enabled: boolean,
  updatedBy: string | null,
  db: Db = prisma,
): Promise<void> {
  await db.siteSetting.upsert({
    where: { key: EMAIL_SETTING_KEY },
    create: { key: EMAIL_SETTING_KEY, value: enabled, updatedBy },
    update: { value: enabled, updatedBy },
  });
}

export type ConfirmationParams = {
  to: string;
  firstName: string;
  serviceName: string;
  amountPaid: number | null;
  servedOn: Date;
  clientId: string;
};
export type ConfirmationSender = (params: ConfirmationParams) => Promise<void>;

export type SendOutcome =
  | { ok: true; client: ClientView }
  | { ok: false; code: EmailRefusal | "not_found" | "error"; message: string };

/**
 * Envoie (ou renvoie) l'e-mail de confirmation à UN client. Respecte les garde-fous purs
 * (interrupteur, e-mail, archivage, 3 envois, 1 par minute). L'envoi est « réservé » en base AVANT
 * l'appel réseau : deux clics simultanés ne produisent jamais deux e-mails ; si l'envoi échoue,
 * la réservation est annulée.
 */
export async function sendConfirmationEmail(
  actor: StaffActor,
  id: string,
  send: ConfirmationSender,
  db: Db = prisma,
  now: Date = new Date(),
): Promise<SendOutcome> {
  const client = await loadOwned(db, actor, id);
  if (!client)
    return { ok: false, code: "not_found", message: NOT_FOUND.message };

  const decision = canSendEmail(
    {
      enabled: await getEmailsEnabled(db),
      email: client.email,
      archived: Boolean(client.archivedAt),
      sendCount: client.emailSendCount,
      lastSentAt: client.emailSentAt,
    },
    now,
  );
  if (!decision.ok) {
    return {
      ok: false,
      code: decision.reason,
      message: EMAIL_REFUSAL_MESSAGES[decision.reason],
    };
  }

  const claimed = await db.whatsappClient.updateMany({
    where: { id, emailSendCount: client.emailSendCount },
    data: { emailSentAt: now, emailSendCount: client.emailSendCount + 1 },
  });
  if (claimed.count === 0) {
    return {
      ok: false,
      code: "too_soon",
      message: EMAIL_REFUSAL_MESSAGES.too_soon,
    };
  }

  try {
    await send({
      to: client.email as string,
      firstName: client.firstName,
      serviceName: client.serviceName,
      amountPaid: client.amountPaid,
      servedOn: client.servedOn,
      clientId: client.id,
    });
  } catch (error) {
    console.error(
      "[whatsapp-clients] envoi de l'e-mail échoué :",
      error instanceof Error ? error.message : error,
    );
    await db.whatsappClient.updateMany({
      where: { id },
      data: {
        emailSentAt: client.emailSentAt,
        emailSendCount: client.emailSendCount,
      },
    });
    return {
      ok: false,
      code: "error",
      message: "L'e-mail n'a pas pu être envoyé. Réessayez dans un instant.",
    };
  }

  const nth = client.emailSendCount + 1;
  await addEvent(
    db,
    id,
    EVENT.EMAIL_SENT,
    `À ${client.email}${nth > 1 ? ` (envoi n° ${nth})` : ""}.`,
    actor,
  );
  return {
    ok: true,
    client: { ...client, emailSentAt: now, emailSendCount: nth },
  };
}

/* ------------------------------------------------------------------ reçu */

const EMPTY_LEGAL: ReceiptLegalInput = {
  companyName: "",
  legalForm: "",
  address: "",
  contactEmail: "",
  registration: "",
  taxId: "",
};

/**
 * Numéro du reçu, attribué à la PREMIÈRE émission puis stable. La séquence Postgres rend
 * l'attribution atomique (la même que les reçus de commande : jamais deux fois le même numéro) ;
 * deux demandes simultanées obtiennent le même numéro. `created` dit si ce numéro vient d'être attribué.
 */
async function ensureReceiptNumber(
  db: Db,
  id: string,
): Promise<{ number: string; created: boolean } | null> {
  const written = await db.$queryRaw<{ receipt_number: string }[]>`
    UPDATE whatsapp_clients
    SET receipt_number = 'REC-' || to_char(served_on, 'YYYY') || '-'
        || lpad(nextval('receipt_number_seq')::text, 6, '0'),
        receipt_issued_at = now()
    WHERE id = ${id}::uuid AND receipt_number IS NULL
      AND amount_paid > 0 AND archived_at IS NULL
    RETURNING receipt_number`;
  if (written[0]) return { number: written[0].receipt_number, created: true };
  const current = await db.whatsappClient.findUnique({
    where: { id },
    select: { receiptNumber: true },
  });
  return current?.receiptNumber
    ? { number: current.receiptNumber, created: false }
    : null;
}

export type ReceiptOutcome =
  | { ok: true; data: ReceiptData; client: ClientView; created: boolean }
  | Failure;

/**
 * Reçu d'une fiche : exige un montant (et une fiche non archivée), attribue le numéro à la
 * première émission (événement « RECU_EMIS » visible du propriétaire) et construit le document.
 */
export async function issueReceipt(
  actor: StaffActor,
  id: string,
  options: { legal?: ReceiptLegalInput } = {},
  db: Db = prisma,
): Promise<ReceiptOutcome> {
  const client = await loadOwned(db, actor, id);
  if (!client) return NOT_FOUND;
  const eligibility = receiptEligibility(client);
  if (!eligibility.ok) {
    return {
      ok: false,
      code: "refused",
      message: RECEIPT_REFUSAL_MESSAGES[eligibility.reason],
    };
  }
  const assigned = await ensureReceiptNumber(db, id);
  if (!assigned) {
    return {
      ok: false,
      code: "error",
      message: "Le numéro du reçu n'a pas pu être attribué. Réessayez.",
    };
  }
  if (assigned.created) {
    await addEvent(
      db,
      id,
      EVENT.RECEIPT_ISSUED,
      `${assigned.number} · ${client.amountPaid} F CFA`,
      actor,
    );
  }
  const legal =
    options.legal ?? (await getLegalSettings().catch(() => EMPTY_LEGAL));
  const refreshed = { ...client, receiptNumber: assigned.number };
  return {
    ok: true,
    created: assigned.created,
    client: refreshed,
    data: buildClientReceiptData({
      number: assigned.number,
      client: refreshed,
      legal,
      siteName: SITE.name,
      phone: SITE.phoneDisplay,
      website: "www.reference-informatique.com",
    }),
  };
}

export type ReceiptSender = (params: {
  to: string;
  firstName: string;
  serviceName: string;
  amountPaid: number;
  receiptNumber: string;
  pdf: Buffer;
}) => Promise<void>;

/**
 * Envoie le reçu par e-mail (PDF joint). Mêmes garde-fous que l'e-mail de confirmation
 * (interrupteur du propriétaire, e-mail valide, 3 envois, 1 par minute) avec leur propre compteur,
 * et même réservation en base avant l'appel réseau.
 */
export async function sendReceiptEmail(
  actor: StaffActor,
  id: string,
  deps: {
    toPdf: (data: ReceiptData) => Promise<Buffer>;
    send: ReceiptSender;
    legal?: ReceiptLegalInput;
  },
  db: Db = prisma,
  now: Date = new Date(),
): Promise<SendOutcome> {
  const client = await loadOwned(db, actor, id);
  if (!client)
    return { ok: false, code: "not_found", message: NOT_FOUND.message };
  const eligibility = receiptEligibility(client);
  if (!eligibility.ok) {
    return {
      ok: false,
      code: eligibility.reason === "archived" ? "archived" : "error",
      message: RECEIPT_REFUSAL_MESSAGES[eligibility.reason],
    };
  }
  const decision = canSendEmail(
    {
      enabled: await getEmailsEnabled(db),
      email: client.email,
      archived: Boolean(client.archivedAt),
      sendCount: client.receiptEmailCount,
      lastSentAt: client.receiptEmailedAt,
    },
    now,
  );
  if (!decision.ok) {
    return {
      ok: false,
      code: decision.reason,
      message: EMAIL_REFUSAL_MESSAGES[decision.reason],
    };
  }

  const issued = await issueReceipt(actor, id, { legal: deps.legal }, db);
  if (!issued.ok)
    return {
      ok: false,
      code: issued.code === "not_found" ? "not_found" : "error",
      message: issued.message,
    };

  const claimed = await db.whatsappClient.updateMany({
    where: { id, receiptEmailCount: client.receiptEmailCount },
    data: {
      receiptEmailedAt: now,
      receiptEmailCount: client.receiptEmailCount + 1,
    },
  });
  if (claimed.count === 0) {
    return {
      ok: false,
      code: "too_soon",
      message: EMAIL_REFUSAL_MESSAGES.too_soon,
    };
  }

  try {
    await deps.send({
      to: client.email as string,
      firstName: client.firstName,
      serviceName: client.serviceName,
      amountPaid: issued.data.total,
      receiptNumber: issued.data.number,
      pdf: await deps.toPdf(issued.data),
    });
  } catch (error) {
    console.error(
      "[whatsapp-clients] envoi du reçu échoué :",
      error instanceof Error ? error.message : error,
    );
    await db.whatsappClient.updateMany({
      where: { id },
      data: {
        receiptEmailedAt: client.receiptEmailedAt,
        receiptEmailCount: client.receiptEmailCount,
      },
    });
    return {
      ok: false,
      code: "error",
      message: "Le reçu n'a pas pu être envoyé. Réessayez dans un instant.",
    };
  }

  const nth = client.receiptEmailCount + 1;
  await addEvent(
    db,
    id,
    EVENT.RECEIPT_SENT,
    `${issued.data.number} à ${client.email}${nth > 1 ? ` (envoi n° ${nth})` : ""}.`,
    actor,
  );
  return {
    ok: true,
    client: { ...issued.client, receiptEmailedAt: now, receiptEmailCount: nth },
  };
}

/* ------------------------------------------------------------------ propriétaire */

/** Nombre de fiches par auteur : sert la carte « Équipe » du tableau de bord. */
export async function countByAuthor(
  since: Date,
  db: Db = prisma,
): Promise<Map<string, number>> {
  const rows = await db.whatsappClient.findMany({
    where: {
      createdAt: { gte: since },
      archivedAt: null,
      createdById: { not: null },
    },
    select: { createdById: true },
    take: LIST_CAP,
  });
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (row.createdById)
      counts.set(row.createdById, (counts.get(row.createdById) ?? 0) + 1);
  }
  return counts;
}
