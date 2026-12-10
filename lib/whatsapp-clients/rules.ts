/**
 * Base « Clients WhatsApp » : règles PURES (aucune base, aucune session, aucun réseau), donc
 * testables à elles seules. Voir PROMPTS-CLIENTS-WHATSAPP.md, décisions D2 à D9.
 */
import { z } from "zod";
import { canonicalPhone } from "@/lib/phone";
import { toCsv as buildCsv } from "@/lib/admin/csv";

/* ------------------------------------------------------------------ constantes */

/** Au plus trois e-mails par fiche (confirmation, puis deux renvois). */
export const MAX_EMAIL_SENDS = 3;
/** Délai minimal entre deux envois pour une même fiche (double clic, rafale). */
export const MIN_EMAIL_INTERVAL_MS = 60_000;
/** Plafond d'un montant saisi (10 millions de F CFA) : au-delà, c'est une faute de frappe. */
export const MAX_AMOUNT = 10_000_000;

/** Clé de l'interrupteur du propriétaire dans `site_settings`. */
export const EMAIL_SETTING_KEY = "whatsapp_clients_email_enabled";

/** Services que l'assistant propose le plus souvent : suggestions de saisie (le champ reste libre). */
export const DEFAULT_SERVICE_SUGGESTIONS = [
  "Activation de Windows 10/11",
  "Activation de Windows + Office",
  "Activation d'Office",
  "Installation de Windows",
  "Installation de Microsoft Office",
  "Dépannage / maintenance PC",
] as const;

/* ------------------------------------------------------------------ événements */

export const EVENT = {
  CREATED: "CREE",
  UPDATED: "MODIFIE",
  CONTACTED: "CONTACTE",
  EMAIL_SENT: "EMAIL_ENVOYE",
  RECEIPT_ISSUED: "RECU_EMIS",
  RECEIPT_SENT: "RECU_ENVOYE",
  ARCHIVED: "ARCHIVE",
  RESTORED: "RESTAURE",
  STOCK_SENT: "LICENCE_ENVOYEE",
} as const;
export type EventType = (typeof EVENT)[keyof typeof EVENT];

export const EVENT_LABELS: Record<EventType, string> = {
  CREE: "Fiche enregistrée",
  MODIFIE: "Fiche modifiée",
  CONTACTE: "Client contacté",
  EMAIL_ENVOYE: "E-mail de confirmation envoyé",
  RECU_EMIS: "Reçu établi",
  RECU_ENVOYE: "Reçu envoyé par e-mail",
  ARCHIVE: "Fiche archivée",
  RESTAURE: "Fiche rétablie",
  LICENCE_ENVOYEE: "Licence ou code envoyé",
};

export function eventLabel(type: string): string {
  return (EVENT_LABELS as Record<string, string>)[type] ?? type;
}

/* ------------------------------------------------------------------ droits */

export type Actor = { id: string; role: "ADMIN" | "ASSISTANT" | "CLIENT" };

/** L'administrateur voit tout ; l'assistant seulement SES fiches ; un client rien. */
export function canAccessClient(
  actor: Actor,
  client: { createdById: string | null },
): boolean {
  if (actor.role === "ADMIN") return true;
  return actor.role === "ASSISTANT" && client.createdById === actor.id;
}

/** Seul l'administrateur supprime définitivement : l'assistant archive. */
export function canDeleteClient(actor: Actor): boolean {
  return actor.role === "ADMIN";
}

/**
 * Fenêtre de correction : l'assistant peut modifier (ou archiver) une fiche qu'il vient
 * d'enregistrer pendant 24 h seulement. Passé ce délai, la fiche est figée pour lui : les chiffres
 * (montants, commission) ne peuvent plus bouger sans le propriétaire, qui peut toujours corriger.
 */
export const ASSISTANT_EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;

export const EDIT_LOCKED_MESSAGE =
  "Cette fiche a été enregistrée il y a plus de 24 h : elle ne peut plus être modifiée. Pour une correction, contactez le propriétaire.";

/** Temps restant pour modifier une fiche (en ms, jamais négatif). */
export function editTimeLeftMs(
  client: { createdAt: Date },
  now: Date = new Date(),
): number {
  return Math.max(
    0,
    client.createdAt.getTime() + ASSISTANT_EDIT_WINDOW_MS - now.getTime(),
  );
}

/** L'administrateur modifie toujours ; l'assistant seulement ses fiches de moins de 24 h. */
export function canEditClient(
  actor: Actor,
  client: { createdById: string | null; createdAt: Date },
  now: Date = new Date(),
): boolean {
  if (actor.role === "ADMIN") return true;
  if (!canAccessClient(actor, client)) return false;
  return editTimeLeftMs(client, now) > 0;
}

/** « 5 h 12 min », « 42 min », « moins d'une minute » : ce qu'il reste pour corriger. */
export function editTimeLeftLabel(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "moins d'une minute";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0
    ? `${hours} h`
    : `${hours} h ${String(rest).padStart(2, "0")}`;
}

/**
 * Ce que la page de la fiche doit montrer à l'assistant : peut-il encore modifier, et une phrase
 * claire (temps restant, ou verrou). L'administrateur n'a jamais de limite.
 */
export function editStatus(
  actor: Actor,
  client: { createdById: string | null; createdAt: Date },
  now: Date = new Date(),
): { allowed: boolean; note: string | null } {
  if (actor.role === "ADMIN") return { allowed: true, note: null };
  if (canEditClient(actor, client, now)) {
    return {
      allowed: true,
      note: `Vous pouvez encore modifier cette fiche pendant ${editTimeLeftLabel(editTimeLeftMs(client, now))} (24 h après l'enregistrement).`,
    };
  }
  return { allowed: false, note: EDIT_LOCKED_MESSAGE };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isClientId(value: string): boolean {
  return UUID.test(value);
}

/* ------------------------------------------------------------------ saisie */

/** Texte d'une ligne : espaces superflus et caractères de contrôle retirés. */
export function cleanText(value: string): string {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Note : plusieurs lignes permises, mais pas de caractères de contrôle. */
export function cleanNote(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** « 4 000 », « 4000 FCFA », « 4.000 » → 4000. Vide → null. Non numérique → NaN. */
export function parseAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const digits = trimmed.replace(/[\s .,]|fcfa|f cfa|xof|cfa|f$/gi, "");
  return /^\d+$/.test(digits) ? Number(digits) : Number.NaN;
}

/** Jour AAAA-MM-JJ du calendrier réel (le 31 février n'existe pas). */
export function isCalendarDay(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Jour d'aujourd'hui en AAAA-MM-JJ (UTC, comme le reste du site). */
export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

const name = (label: string) =>
  z
    .string()
    .transform(cleanText)
    .pipe(
      z
        .string()
        .min(2, { error: `Indiquez ${label}.` })
        .max(60, { error: "Ce nom est trop long." }),
    );

export function clientSchema(now: Date = new Date()) {
  const latest = new Date(now.getTime() + 24 * 3_600_000)
    .toISOString()
    .slice(0, 10);
  return z.object({
    firstName: name("le prénom"),
    lastName: name("le nom"),
    phone: z
      .string()
      .transform((value) => canonicalPhone(value.trim()))
      .pipe(
        z
          .string()
          .refine((value) => value.replace(/\D/g, "").length >= 8, {
            error: "Indiquez un numéro valide (au moins 8 chiffres).",
          })
          .refine((value) => value.replace(/\D/g, "").length <= 15, {
            error: "Ce numéro est trop long.",
          })
          .refine((value) => value.startsWith("+"), {
            error: "Choisissez l'indicatif du pays avant le numéro.",
          }),
      ),
    email: z
      .string()
      .transform((value) => value.trim().toLowerCase())
      .pipe(
        z.union([
          z.literal(""),
          z
            .string()
            .max(200, { error: "Cette adresse est trop longue." })
            .pipe(
              z.email({
                error: "Cette adresse e-mail semble incorrecte.",
              }),
            ),
        ]),
      )
      .transform((value) => (value === "" ? null : value)),
    serviceName: z
      .string()
      .transform(cleanText)
      .pipe(
        z
          .string()
          .min(3, { error: "Indiquez le service payé par le client." })
          .max(120, { error: "Ce nom de service est trop long." }),
      ),
    amountPaid: z
      .string()
      .transform(parseAmount)
      .refine((value) => value === null || Number.isInteger(value), {
        error: "Indiquez un montant en chiffres (par exemple 4000).",
      })
      .refine((value) => value === null || value >= 1, {
        error: "Le montant doit être supérieur à zéro.",
      })
      .refine((value) => value === null || value <= MAX_AMOUNT, {
        error: "Ce montant est trop élevé : vérifiez-le.",
      }),
    servedOn: z
      .string()
      .trim()
      .refine(isCalendarDay, { error: "Indiquez une date valide." })
      .refine((value) => value <= latest, {
        error: "Cette date est dans le futur.",
      }),
    notes: z
      .string()
      .transform(cleanNote)
      .pipe(
        z.string().max(1000, {
          error: "Cette note est trop longue (1000 caractères).",
        }),
      )
      .transform((value) => (value === "" ? null : value)),
  });
}

export type ClientInput = z.output<ReturnType<typeof clientSchema>>;

/** Champs du formulaire (FormData) → objet à valider. Un champ absent devient une chaîne vide. */
export function readClientForm(formData: FormData) {
  const text = (key: string) => String(formData.get(key) ?? "");
  return {
    firstName: text("firstName"),
    lastName: text("lastName"),
    phone: text("phone"),
    email: text("email"),
    serviceName: text("serviceName"),
    amountPaid: text("amountPaid"),
    servedOn: text("servedOn"),
    notes: text("notes"),
  };
}

/* ------------------------------------------------------------------ fiches */

/** Fiche telle que les pages la lisent (jamais d'objet Prisma brut). */
export type ClientView = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  serviceName: string;
  amountPaid: number | null;
  servedOn: Date;
  notes: string | null;
  createdById: string | null;
  createdByLabel: string | null;
  emailSentAt: Date | null;
  emailSendCount: number;
  receiptNumber: string | null;
  receiptIssuedAt: Date | null;
  receiptEmailedAt: Date | null;
  receiptEmailCount: number;
  archivedAt: Date | null;
  archiveReason: string | null;
  createdAt: Date;
};

export function fullName(client: Pick<ClientView, "firstName" | "lastName">) {
  return `${client.firstName} ${client.lastName}`.trim();
}

/** Référence courte de la fiche, affichée à l'écran. */
export function clientRef(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

/** Fiches dont le téléphone est déjà enregistré (compare les chiffres : « +226 70 12 » = « +22670 12 »). */
export function findDuplicates<T extends { phone: string }>(
  existing: readonly T[],
  phone: string,
): T[] {
  const digits = phone.replace(/\D/g, "");
  return existing.filter(
    (client) => client.phone.replace(/\D/g, "") === digits,
  );
}

/** Suggestions de service : ceux déjà saisis (les plus fréquents d'abord), puis les suggestions par défaut. */
export function suggestServices(
  used: readonly string[],
  fallback: readonly string[] = DEFAULT_SERVICE_SUGGESTIONS,
): string[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const raw of used) {
    const label = cleanText(raw);
    if (!label) continue;
    const key = label.toLowerCase();
    const entry = counts.get(key);
    if (entry) entry.count += 1;
    else counts.set(key, { label, count: 1 });
  }
  const ordered = Array.from(counts.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"))
    .map((entry) => entry.label);
  const seen = new Set(ordered.map((label) => label.toLowerCase()));
  for (const suggestion of fallback) {
    if (!seen.has(suggestion.toLowerCase())) ordered.push(suggestion);
  }
  return ordered;
}

/* ------------------------------------------------------------------ e-mail */

export type EmailRefusal =
  "disabled" | "no_email" | "limit" | "too_soon" | "archived";

export const EMAIL_REFUSAL_MESSAGES: Record<EmailRefusal, string> = {
  disabled: "L'envoi d'e-mails aux clients n'est pas activé.",
  no_email: "Ce client n'a pas d'adresse e-mail.",
  limit: `Un e-mail a déjà été envoyé ${MAX_EMAIL_SENDS} fois à ce client : limite atteinte.`,
  too_soon: "Un e-mail vient déjà de partir : patientez une minute.",
  archived: "Cette fiche est archivée : rétablissez-la pour écrire au client.",
};

/**
 * Peut-on envoyer (ou renvoyer) l'e-mail de confirmation ?
 *  - jamais si le propriétaire n'a pas allumé l'interrupteur ;
 *  - jamais sans e-mail, jamais sur une fiche archivée ;
 *  - au plus MAX_EMAIL_SENDS envois, espacés d'au moins MIN_EMAIL_INTERVAL_MS.
 */
export function canSendEmail(
  input: {
    enabled: boolean;
    email: string | null;
    archived: boolean;
    sendCount: number;
    lastSentAt: Date | null;
  },
  now: Date = new Date(),
): { ok: true } | { ok: false; reason: EmailRefusal } {
  if (!input.enabled) return { ok: false, reason: "disabled" };
  if (input.archived) return { ok: false, reason: "archived" };
  if (!input.email || !z.email().safeParse(input.email).success) {
    return { ok: false, reason: "no_email" };
  }
  if (input.sendCount >= MAX_EMAIL_SENDS) return { ok: false, reason: "limit" };
  if (
    input.lastSentAt &&
    now.getTime() - input.lastSentAt.getTime() < MIN_EMAIL_INTERVAL_MS
  ) {
    return { ok: false, reason: "too_soon" };
  }
  return { ok: true };
}

export function emailStatus(
  client: Pick<ClientView, "email" | "emailSentAt">,
): "none" | "sent" | "pending" {
  if (!client.email) return "none";
  return client.emailSentAt ? "sent" : "pending";
}

/* ------------------------------------------------------------------ reçu */

export type ReceiptRefusal = "no_amount" | "archived";

export const RECEIPT_REFUSAL_MESSAGES: Record<ReceiptRefusal, string> = {
  no_amount:
    "Indiquez le montant payé (bouton « Modifier ») : un reçu en a besoin.",
  archived: "Cette fiche est archivée : rétablissez-la pour faire un reçu.",
};

/** Un reçu exige un montant connu et supérieur à zéro, sur une fiche non archivée. */
export function receiptEligibility(
  client: Pick<ClientView, "amountPaid" | "archivedAt">,
): { ok: true } | { ok: false; reason: ReceiptRefusal } {
  if (client.archivedAt) return { ok: false, reason: "archived" };
  if (!client.amountPaid || client.amountPaid < 1) {
    return { ok: false, reason: "no_amount" };
  }
  return { ok: true };
}

/* ------------------------------------------------------------------ contact */

/**
 * Premier message WhatsApp proposé pour reprendre contact avec le client. Neutre et vrai :
 * aucune promesse, aucun prix, aucun lien de paiement.
 */
export function contactMessage(
  client: Pick<ClientView, "firstName" | "serviceName">,
): string {
  return [
    `Bonjour ${client.firstName},`,
    "",
    `Ici l'équipe Référence Informatique. Nous prenons de vos nouvelles après votre service « ${client.serviceName} » : tout fonctionne comme vous le souhaitez ?`,
    "",
    "Si vous avez besoin d'aide, répondez simplement à ce message.",
  ].join("\n");
}

/* ------------------------------------------------------------------ chiffres */

export type ClientSummary = {
  total: number;
  active: number;
  archived: number;
  today: number;
  last7Days: number;
  last30Days: number;
  withEmail: number;
  emailsSent: number;
  receipts: number;
  /** Somme des montants déclarés des fiches non archivées (F CFA). */
  declaredAmount: number;
  byService: { service: string; count: number }[];
};

const DAY_MS = 24 * 3_600_000;
const startOfDayUtc = (now: Date) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

/** Chiffres d'une liste de fiches. `today`, `last7Days` et `last30Days` comptent les fiches ENREGISTRÉES (date de création). */
export function summarizeClients(
  clients: readonly Pick<
    ClientView,
    | "serviceName"
    | "amountPaid"
    | "email"
    | "emailSendCount"
    | "receiptNumber"
    | "archivedAt"
    | "createdAt"
  >[],
  now: Date = new Date(),
): ClientSummary {
  const dayStart = startOfDayUtc(now).getTime();
  const live = clients.filter((client) => !client.archivedAt);
  const byService = new Map<string, number>();
  for (const client of live) {
    byService.set(
      client.serviceName,
      (byService.get(client.serviceName) ?? 0) + 1,
    );
  }
  const since = (days: number) => dayStart - (days - 1) * DAY_MS;
  return {
    total: clients.length,
    active: live.length,
    archived: clients.length - live.length,
    today: live.filter((c) => c.createdAt.getTime() >= dayStart).length,
    last7Days: live.filter((c) => c.createdAt.getTime() >= since(7)).length,
    last30Days: live.filter((c) => c.createdAt.getTime() >= since(30)).length,
    withEmail: live.filter((c) => c.email).length,
    emailsSent: clients.reduce((sum, c) => sum + c.emailSendCount, 0),
    receipts: clients.filter((c) => c.receiptNumber).length,
    declaredAmount: live.reduce((sum, c) => sum + (c.amountPaid ?? 0), 0),
    byService: Array.from(byService.entries())
      .map(([service, count]) => ({ service, count }))
      .sort(
        (a, b) => b.count - a.count || a.service.localeCompare(b.service, "fr"),
      ),
  };
}

/* ------------------------------------------------------------------ export CSV */

export const CLIENT_CSV_HEADER = [
  "Enregistré par",
  "Prénom",
  "Nom",
  "Téléphone",
  "E-mail",
  "Service payé",
  "Montant payé (F CFA)",
  "Date du paiement",
  "Note",
  "E-mails envoyés",
  "N° de reçu",
  "Archivée",
  "Enregistrée le",
];

/**
 * Un numéro « +226 70123456 » commencerait par « + » : le tableur le prendrait pour une
 * formule (neutralisée par une apostrophe visible). On l'écrit « (+226) 70123456 ».
 */
export function csvPhone(phone: string): string {
  const match = /^\+(\d{1,4}) (.+)$/.exec(phone);
  return match ? `(+${match[1]}) ${match[2]}` : phone;
}

/** Lignes de l'export, dans l'ordre de CLIENT_CSV_HEADER. */
export function clientCsvRows(clients: readonly ClientView[]): unknown[][] {
  return clients.map((client) => [
    client.createdByLabel ?? "",
    client.firstName,
    client.lastName,
    csvPhone(client.phone),
    client.email ?? "",
    client.serviceName,
    client.amountPaid ?? "",
    client.servedOn.toISOString().slice(0, 10),
    client.notes ?? "",
    client.emailSendCount,
    client.receiptNumber ?? "",
    client.archivedAt ? "Oui" : "Non",
    client.createdAt.toISOString().slice(0, 10),
  ]);
}

/** Export pour Excel français (BOM UTF-8, « ; », CRLF, formules neutralisées). */
export function clientsToCsv(clients: readonly ClientView[]): string {
  return buildCsv(CLIENT_CSV_HEADER, clientCsvRows(clients));
}

/* ------------------------------------------------------------------ reçu : verrou */

/**
 * Une fois le reçu établi (numéro attribué), le montant, le service et la date ne changent plus :
 * un reçu numéroté ne doit pas pouvoir être « refait » avec un autre contenu. Renvoie les champs
 * qu'on essaie de modifier (vide = rien d'interdit).
 */
export function receiptLockedChanges(
  current: Pick<
    ClientView,
    "receiptNumber" | "amountPaid" | "servedOn" | "serviceName"
  >,
  next: { amountPaid: number | null; servedOn: string; serviceName: string },
): string[] {
  if (!current.receiptNumber) return [];
  const changed: string[] = [];
  if ((current.amountPaid ?? null) !== next.amountPaid)
    changed.push("le montant");
  if (current.servedOn.toISOString().slice(0, 10) !== next.servedOn)
    changed.push("la date");
  if (current.serviceName !== next.serviceName) changed.push("le service");
  return changed;
}

/* ------------------------------------------------------------------ recherche */

/**
 * Recherche libre : nom, prénom, e-mail, service, note, et téléphone en comparant les chiffres
 * (« 22670123456 », « 70 12 34 56 » ou « +226 70123456 » trouvent la même fiche).
 */
export function matchesQuery(
  client: Pick<
    ClientView,
    | "firstName"
    | "lastName"
    | "phone"
    | "email"
    | "serviceName"
    | "notes"
    | "receiptNumber"
  >,
  query: string,
): boolean {
  const needle = cleanText(query).toLowerCase();
  if (!needle) return true;
  const haystack = [
    client.firstName,
    client.lastName,
    `${client.firstName} ${client.lastName}`,
    client.email ?? "",
    client.serviceName,
    client.notes ?? "",
    client.receiptNumber ?? "",
  ]
    .join(" ")
    .toLowerCase();
  if (haystack.includes(needle)) return true;
  const digits = needle.replace(/\D/g, "");
  return digits.length >= 3 && client.phone.replace(/\D/g, "").includes(digits);
}

/** Paramètre « ok » d'une adresse : une seule valeur texte, ou undefined. */
export function paramFlash(
  value: string | string[] | undefined,
): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && /^[a-z_]{3,30}$/.test(raw) ? raw : undefined;
}

/* ------------------------------------------------------------------ filtres */

export type ClientFilters = {
  q?: string;
  /** Administrateur seulement : les fiches d'un assistant précis. */
  assistantId?: string;
  service?: string;
  /** Enregistrées depuis N jours. */
  days?: number;
  state?: "active" | "archived" | "all";
};

export const PERIOD_CHOICES = [7, 30, 90] as const;

const one = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() || undefined;

/**
 * Filtres d'une liste, lus dans l'adresse (page et export CSV partagent cette lecture) :
 * `q`, `assistant` (identifiant), `service`, `jours` (7, 30 ou 90), `etat` (archivees | toutes).
 * Toute valeur inattendue est ignorée.
 */
export function parseClientFilters(
  input: Record<string, string | string[] | undefined>,
): ClientFilters {
  const q = one(input.q)?.slice(0, 80);
  const assistant = one(input.assistant);
  const service = one(input.service)?.slice(0, 120);
  const days = Number(one(input.jours));
  const state = one(input.etat);
  return {
    q: q || undefined,
    assistantId: assistant && isClientId(assistant) ? assistant : undefined,
    service: service || undefined,
    days: (PERIOD_CHOICES as readonly number[]).includes(days)
      ? days
      : undefined,
    state:
      state === "archivees"
        ? "archived"
        : state === "toutes"
          ? "all"
          : "active",
  };
}
