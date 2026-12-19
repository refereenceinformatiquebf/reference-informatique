/**
 * Commande de la clé de formations depuis sa page de vente : règles PURES (ni base ni réseau), partagées
 * par le formulaire, l'action serveur, les e-mails à l'équipe et les tests.
 */
import { z } from "zod";
import { addDays, dateOf, isDay, type Day } from "@/lib/availability/rules";
import { canonicalPhone } from "@/lib/phone";
import { MAX_KEY_QUANTITY } from "@/lib/validations/order";
import { BF_CITIES, OTHER_CITY, isOuagadougou } from "./city";

export { KEY_PATH, KEY_SLUG } from "./path";

export { BF_CITIES, OTHER_CITY, isOuagadougou };

/** On livre au plus tôt demain, au plus tard dans un mois. */
export const MAX_DAYS_AHEAD = 30;

export function deliveryBounds(today: Day): { min: Day; max: Day } {
  return { min: addDays(today, 1), max: addDays(today, MAX_DAYS_AHEAD) };
}

/**
 * Huit chiffres burkinabè, quelle que soit la façon de les écrire : « 70 12 34 56 »,
 * « +226 70123456 », « 0022670123456 », « 22670123456 ». Null si ce n'est pas un numéro du Burkina Faso.
 */
export function parseBurkinaPhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00226")) digits = digits.slice(5);
  else if (digits.startsWith("226") && digits.length === 11)
    digits = digits.slice(3);
  return /^\d{8}$/.test(digits) ? digits : null;
}

/** « +226 70123456 » : le format rangé partout sur le site (lib/phone.ts). */
export const burkinaPhone = (digits: string) => `+226 ${digits}`;

/**
 * Numéro WhatsApp de l'acheteur : burkinabè (rendu « +226 70123456 ») ou étranger, avec son indicatif
 * (« +33 612345678 ») — un proche à l'étranger commande pour quelqu'un au Burkina. Null si inutilisable.
 */
export function parseBuyerPhone(raw: string): string | null {
  const text = raw.trim();
  const local = parseBurkinaPhone(text);
  if (local) return burkinaPhone(local);
  if (!/^(\+|00)/.test(text)) return null;
  const digits = text.replace(/\D/g, "").replace(/^00/, "");
  // Un « +226 » de mauvaise longueur est une faute de frappe, pas un numéro étranger.
  if (digits.startsWith("226") || digits.length < 9 || digits.length > 15) {
    return null;
  }
  return canonicalPhone(`+${digits}`);
}

export const isBurkinaNumber = (phone: string) => phone.startsWith("+226 ");

/** La personne qui reçoit la clé quand ce n'est pas l'acheteur. */
export type KeyRecipient = { name: string; phone: string };

type RecipientErrors = Partial<
  Record<"recipientName" | "recipientPhone", string[]>
>;

/** Nom et numéro burkinabè de la personne qui reçoit la clé, ou les champs à corriger. */
export function parseRecipient(
  rawName: string | undefined,
  rawPhone: string | undefined,
):
  | { ok: true; recipient: KeyRecipient }
  | { ok: false; errors: RecipientErrors } {
  // Une ligne de la note de commande : le nom ne doit ni la couper ni l'allonger sans fin.
  const name = (rawName ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const phone = parseBurkinaPhone(rawPhone ?? "");
  const errors: RecipientErrors = {};
  if (name.length < 2) {
    errors.recipientName = [
      "Indiquez le nom de la personne qui reçoit la clé.",
    ];
  }
  if (phone === null) {
    errors.recipientPhone = [
      "Indiquez son numéro au Burkina Faso (8 chiffres, par exemple 70 12 34 56).",
    ];
  }
  return phone === null || errors.recipientName
    ? { ok: false, errors }
    : { ok: true, recipient: { name, phone: burkinaPhone(phone) } };
}

export type DeliveryWish = { kind: "asap" } | { kind: "date"; day: Day };

/** Comment le client paie : à la livraison (Ouagadougou seulement) ou en ligne tout de suite. */
export type PaymentMode = "delivery" | "online";
/** Livraison à Ouagadougou, expédition vers toutes les autres villes. */
export type TransportMode = "livraison" | "expedition";

export type KeyOrderInput = {
  firstName: string;
  lastName: string;
  /** Numéro WhatsApp de l'acheteur, avec indicatif (« +226 70123456 », « +33 612345678 »). */
  phone: string;
  /** Renseigné quand la clé est remise à quelqu'un d'autre (obligatoire si l'acheteur est à l'étranger). */
  recipient: KeyRecipient | null;
  city: string;
  address: string;
  wish: DeliveryWish;
  quantity: number;
  email: string | null;
  mode: TransportMode;
  payment: PaymentMode;
};

export type KeyOrderField =
  | "firstName"
  | "lastName"
  | "phone"
  | "recipientName"
  | "recipientPhone"
  | "city"
  | "address"
  | "date"
  | "quantity"
  | "email";

const name = (message: string) =>
  z.string().trim().min(2, { error: message }).max(60, {
    error: "C'est un peu long : 60 caractères au maximum.",
  });

/** Le formulaire, vérifié à la date du jour (le jour de livraison dépend d'elle). */
export function keyOrderSchema(today: Day) {
  const { min, max } = deliveryBounds(today);
  return z
    .object({
      firstName: name("Indiquez votre prénom."),
      lastName: name("Indiquez votre nom."),
      phone: z
        .string()
        .trim()
        .max(30, { error: "Ce numéro est trop long." })
        .refine((value) => parseBuyerPhone(value) !== null, {
          error:
            "Indiquez votre numéro WhatsApp : 8 chiffres au Burkina Faso, ou avec l'indicatif de votre pays (par exemple +33…).",
        })
        .transform((value) => parseBuyerPhone(value) as string),
      // « pour moi » ou « pour un proche » : un acheteur à l'étranger commande toujours pour un proche.
      forWhom: z.enum(["me", "relative"]).default("me"),
      recipientName: z.string().trim().max(80).optional(),
      recipientPhone: z.string().trim().max(30).optional(),
      city: z.string().trim().min(2, { error: "Choisissez votre ville." }),
      otherCity: z.string().trim().max(60).optional(),
      address: z
        .string()
        .trim()
        .min(5, {
          error:
            "Indiquez votre quartier et un repère (par exemple « Cissin, près de la station »).",
        })
        .max(300, { error: "300 caractères au maximum." }),
      when: z.enum(["asap", "date"]),
      date: z.string().trim().optional(),
      // Ce que le client a choisi. Le serveur le REDÉCIDE : hors Ouagadougou, le paiement est toujours en ligne.
      pay: z.enum(["delivery", "online"]).optional(),
      quantity: z.coerce
        .number()
        .int()
        .min(1, { error: `Choisissez entre 1 et ${MAX_KEY_QUANTITY} clés.` })
        .max(MAX_KEY_QUANTITY, {
          error: `Choisissez entre 1 et ${MAX_KEY_QUANTITY} clés.`,
        }),
      email: z
        .string()
        .trim()
        .max(200)
        .optional()
        .transform((value) => (value ? value.toLowerCase() : null))
        .refine(
          (value) =>
            value === null || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value),
          { error: "Cette adresse e-mail semble incorrecte." },
        ),
    })
    .superRefine((value, context) => {
      if (value.city === OTHER_CITY && !value.otherCity) {
        context.addIssue({
          code: "custom",
          path: ["city"],
          message: "Indiquez le nom de votre ville.",
        });
      }
      const foreign = !isBurkinaNumber(value.phone);
      if (foreign || value.forWhom === "relative") {
        const checked = parseRecipient(
          value.recipientName,
          value.recipientPhone,
        );
        if (!checked.ok) {
          for (const [path, messages] of Object.entries(checked.errors)) {
            context.addIssue({
              code: "custom",
              path: [path],
              message: messages[0],
            });
          }
        }
      }
      // Le paiement en ligne a besoin d'une adresse e-mail (page de paiement et reçu).
      const city =
        value.city === OTHER_CITY ? (value.otherCity ?? "") : value.city;
      const payment = decidePayment(city, value.pay, foreign);
      if (payment === "online" && value.email === null) {
        context.addIssue({
          code: "custom",
          path: ["email"],
          message:
            "Indiquez votre adresse e-mail : elle sert à la page de paiement et à votre reçu.",
        });
      }
      if (value.when === "date") {
        const day = value.date ?? "";
        if (!isDay(day) || day < min || day > max) {
          context.addIssue({
            code: "custom",
            path: ["date"],
            message: `Choisissez un jour entre demain et dans ${MAX_DAYS_AHEAD} jours.`,
          });
        }
      }
    })
    .transform((value): KeyOrderInput => {
      const typed =
        value.city === OTHER_CITY ? (value.otherCity ?? "") : value.city;
      // « ouaga » tapé dans « autre ville » est bien Ouagadougou.
      const city = isOuagadougou(typed) ? "Ouagadougou" : typed;
      const foreign = !isBurkinaNumber(value.phone);
      const checked = parseRecipient(value.recipientName, value.recipientPhone);
      return {
        firstName: value.firstName,
        lastName: value.lastName,
        phone: value.phone,
        recipient:
          (foreign || value.forWhom === "relative") && checked.ok
            ? checked.recipient
            : null,
        city,
        address: value.address,
        wish:
          value.when === "date"
            ? { kind: "date", day: value.date as Day }
            : { kind: "asap" },
        quantity: value.quantity,
        email: value.email,
        mode: transportMode(city),
        payment: decidePayment(city, value.pay, foreign),
      };
    });
}

/** Ouagadougou : livraison. Toute autre ville : expédition. */
export const transportMode = (city: string): TransportMode =>
  isOuagadougou(city) ? "livraison" : "expedition";

/**
 * Le paiement à la livraison n'existe qu'à Ouagadougou (et c'est le choix par défaut) ; dans toute autre
 * ville, la clé est expédiée une fois le paiement en ligne effectué. Un acheteur à l'étranger (numéro non
 * burkinabè) paie toujours en ligne. Une demande contraire est ignorée.
 */
export function decidePayment(
  city: string,
  choice: PaymentMode | undefined,
  foreign = false,
): PaymentMode {
  return !foreign && isOuagadougou(city) && choice !== "online"
    ? "delivery"
    : "online";
}

/* ------------------------------- Libellés ------------------------------- */

/** « samedi 27 décembre 2026 » */
export function longDayLabel(day: Day): string {
  return dateOf(day).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

type FaqItem = { question: string; answer: string };

/** Compare deux intitulés sans tenir compte des espaces insécables, de la casse ni des doubles espaces. */
const sameQuestion = (text: string) =>
  text
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/**
 * FAQ de la page de la clé : les questions propres à la page (livraison, paiement, jour de livraison)
 * passent en tête et REMPLACENT celles de la fiche produit qui portent le même intitulé (aucun doublon,
 * même si la fiche en base contient des espaces insécables) ; les autres questions de la page viennent
 * en dernier.
 */
export function mergeFaq(
  catalog: FaqItem[],
  page: FaqItem[],
  leading = 3,
): FaqItem[] {
  const replaced = new Set(page.map((item) => sameQuestion(item.question)));
  return [
    ...page.slice(0, leading),
    ...catalog.filter((item) => !replaced.has(sameQuestion(item.question))),
    ...page.slice(leading),
  ];
}

/** « le plus tôt possible » ou « le samedi 27 décembre 2026 ». */
export function wishLabel(wish: DeliveryWish): string {
  return wish.kind === "asap"
    ? "le plus tôt possible"
    : `le ${longDayLabel(wish.day)}`;
}

/** « Livraison à Ouagadougou, paiement à la livraison » / « Expédition vers Bobo-Dioulasso, paiement en ligne ». */
export function modeLabel(
  input: Pick<KeyOrderInput, "mode" | "payment" | "city">,
): string {
  const where =
    input.mode === "livraison"
      ? `Livraison à ${input.city}`
      : `Expédition vers ${input.city}`;
  return `${where}, ${input.payment === "delivery" ? "paiement à la livraison" : "paiement en ligne"}`;
}

/** Note de la commande : l'équipe y lit le jour voulu (ligne 1) et le mode (ligne 2). */
export const WISH_NOTE_PREFIX = "Livraison souhaitée : ";
export const MODE_NOTE_PREFIX = "Mode : ";
export const wishNote = (wish: DeliveryWish) =>
  `${WISH_NOTE_PREFIX}${wishLabel(wish)}.`;
export const RECIPIENT_NOTE_PREFIX = "Destinataire : ";
/** « Destinataire : Issa Sawadogo, +226 70123456. » */
export const recipientNote = (recipient: KeyRecipient) =>
  `${RECIPIENT_NOTE_PREFIX}${recipient.name}, ${recipient.phone}.`;

export const orderNote = (
  input: Pick<KeyOrderInput, "wish" | "mode" | "payment" | "city"> & {
    recipient?: KeyRecipient | null;
  },
) =>
  [
    wishNote(input.wish),
    `${MODE_NOTE_PREFIX}${modeLabel(input)}.`,
    ...(input.recipient ? [recipientNote(input.recipient)] : []),
  ].join("\n");

/**
 * La note d'une commande avec la personne qui reçoit la clé mise à jour (ou retirée) : les autres lignes,
 * dont celles écrites par l'équipe, sont conservées. Null si la note devient vide.
 */
export function withRecipientNote(
  note: string | null | undefined,
  recipient: KeyRecipient | null,
): string | null {
  const lines = (note ?? "")
    .split("\n")
    .filter((line) => !line.startsWith(RECIPIENT_NOTE_PREFIX));
  if (recipient) lines.push(recipientNote(recipient));
  return lines.filter(Boolean).join("\n") || null;
}

/** Relit la personne qui reçoit la clé dans la note d'une commande. */
export function recipientFromNote(
  note: string | null | undefined,
): KeyRecipient | null {
  const line = note
    ?.split("\n")
    .find((item) => item.startsWith(RECIPIENT_NOTE_PREFIX));
  const match = line
    ?.slice(RECIPIENT_NOTE_PREFIX.length)
    .match(/^(.*), (\+[\d ]+)\.$/);
  return match ? { name: match[1], phone: match[2] } : null;
}

/** Relit le mode (livraison ou expédition, paiement) dans la note d'une commande. */
export function modeFromNote(note: string | null | undefined): string | null {
  const line = note
    ?.split("\n")
    .find((item) => item.startsWith(MODE_NOTE_PREFIX));
  return line ? line.slice(MODE_NOTE_PREFIX.length).replace(/\.$/, "") : null;
}

/** Relit le jour voulu dans la note d'une commande (affichage en administration). */
export function wishFromNote(note: string | null | undefined): string | null {
  const line = note
    ?.split("\n")
    .find((item) => item.startsWith(WISH_NOTE_PREFIX));
  return line ? line.slice(WISH_NOTE_PREFIX.length).replace(/\.$/, "") : null;
}

/** Les lignes « jour voulu », « mode » et « destinataire » d'une note de commande, pour l'e-mail à l'équipe ; null s'il n'y en a pas. */
export function keyNoteSummary(note: string | null | undefined): string | null {
  const lines = (note ?? "")
    .split("\n")
    .filter((line) =>
      [WISH_NOTE_PREFIX, MODE_NOTE_PREFIX, RECIPIENT_NOTE_PREFIX].some(
        (prefix) => line.startsWith(prefix),
      ),
    );
  return lines.length > 0 ? lines.join("\n") : null;
}

/** Message que le client envoie à l'équipe depuis la page de remerciement. */
export function confirmationMessage(order: {
  reference: string;
  firstName: string;
  quantity: number;
  city: string;
  address: string;
  wish: string;
  /** La personne qui reçoit la clé, si ce n'est pas le client. */
  recipientName?: string;
}): string {
  return [
    `Bonjour, c'est ${order.firstName}. Je viens de commander la Clé de Formations Complètes.`,
    `Référence : ${order.reference}`,
    `Nombre de clés : ${order.quantity}`,
    ...(order.recipientName ? [`Pour : ${order.recipientName}`] : []),
    `Livraison : ${order.city}, ${order.address}`,
    `Jour souhaité : ${order.wish}`,
    "Merci !",
  ].join("\n");
}
