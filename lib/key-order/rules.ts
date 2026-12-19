/**
 * Commande de la clé de formations depuis sa page de vente : règles PURES (ni base ni réseau), partagées
 * par le formulaire, l'action serveur, les e-mails à l'équipe et les tests.
 */
import { z } from "zod";
import { addDays, dateOf, isDay, type Day } from "@/lib/availability/rules";
import { MAX_KEY_QUANTITY } from "@/lib/validations/order";
import { BF_CITIES, OTHER_CITY, isOuagadougou } from "./city";
import { STATION_OTHER, addressWithPosition, stationLine } from "./delivery";

export { KEY_ORDER_PATH, KEY_PATH, KEY_SLUG } from "./path";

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

export type DeliveryWish = { kind: "asap" } | { kind: "date"; day: Day };

/** Comment le client paie : à la livraison (Ouagadougou seulement) ou en ligne tout de suite. */
export type PaymentMode = "delivery" | "online";
/** Livraison à Ouagadougou, expédition vers toutes les autres villes. */
export type TransportMode = "livraison" | "expedition";

export type KeyOrderInput = {
  firstName: string;
  lastName: string;
  /** Huit chiffres, sans indicatif. */
  phone: string;
  city: string;
  /** Quartier et repère (et position) à Ouagadougou ; gare de préférence ailleurs. */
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
  | "city"
  | "address"
  | "station"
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
        .refine((value) => parseBurkinaPhone(value) !== null, {
          error:
            "Indiquez un numéro WhatsApp du Burkina Faso (8 chiffres, par exemple 70 12 34 56).",
        })
        .transform((value) => parseBurkinaPhone(value) as string),
      city: z.string().trim().min(2, { error: "Choisissez votre ville." }),
      otherCity: z.string().trim().max(60).optional(),
      // À Ouagadougou seulement (vérifié plus bas, selon la ville).
      address: z
        .string()
        .trim()
        .max(300, { error: "300 caractères au maximum." })
        .optional(),
      position: z.string().trim().max(60).optional(),
      // Hors Ouagadougou seulement : la gare où envoyer le colis.
      station: z.string().trim().max(60).optional(),
      otherStation: z
        .string()
        .trim()
        .max(60, { error: "60 caractères au maximum." })
        .optional(),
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
      const city =
        value.city === OTHER_CITY ? (value.otherCity ?? "") : value.city;
      // Ouagadougou : on livre, il faut le lieu. Ailleurs : on expédie à une gare.
      if (isOuagadougou(city) && (value.address ?? "").length < 5) {
        context.addIssue({
          code: "custom",
          path: ["address"],
          message:
            "Indiquez votre quartier et un repère (par exemple « Cissin, près de la station »).",
        });
      }
      if (
        city &&
        !isOuagadougou(city) &&
        value.station === STATION_OTHER &&
        (value.otherStation ?? "").length < 2
      ) {
        context.addIssue({
          code: "custom",
          path: ["station"],
          message:
            "Indiquez le nom de la gare, ou choisissez « Sans préférence ».",
        });
      }
      // Le paiement en ligne a besoin d'une adresse e-mail (page de paiement et reçu).
      if (decidePayment(city, value.pay) === "online" && value.email === null) {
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
      return {
        firstName: value.firstName,
        lastName: value.lastName,
        phone: value.phone,
        city,
        address: isOuagadougou(city)
          ? addressWithPosition(value.address as string, value.position)
          : stationLine(value.station, value.otherStation),
        wish:
          value.when === "date"
            ? { kind: "date", day: value.date as Day }
            : { kind: "asap" },
        quantity: value.quantity,
        email: value.email,
        mode: transportMode(city),
        payment: decidePayment(city, value.pay),
      };
    });
}

/** Ouagadougou : livraison. Toute autre ville : expédition. */
export const transportMode = (city: string): TransportMode =>
  isOuagadougou(city) ? "livraison" : "expedition";

/**
 * Le paiement à la livraison n'existe qu'à Ouagadougou (et c'est le choix par défaut) ; dans toute autre
 * ville, la clé est expédiée une fois le paiement en ligne effectué. Une demande contraire est ignorée.
 */
export function decidePayment(
  city: string,
  choice: PaymentMode | undefined,
): PaymentMode {
  return isOuagadougou(city) && choice !== "online" ? "delivery" : "online";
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
export const orderNote = (
  input: Pick<KeyOrderInput, "wish" | "mode" | "payment" | "city">,
) => `${wishNote(input.wish)}\n${MODE_NOTE_PREFIX}${modeLabel(input)}.`;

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

/** Les lignes « jour voulu » et « mode » d'une note de commande, pour l'e-mail à l'équipe ; null s'il n'y en a pas. */
export function keyNoteSummary(note: string | null | undefined): string | null {
  const lines = (note ?? "")
    .split("\n")
    .filter(
      (line) =>
        line.startsWith(WISH_NOTE_PREFIX) || line.startsWith(MODE_NOTE_PREFIX),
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
}): string {
  return [
    `Bonjour, c'est ${order.firstName}. Je viens de commander la Clé de Formations Complètes.`,
    `Référence : ${order.reference}`,
    `Nombre de clés : ${order.quantity}`,
    `Livraison : ${order.city}, ${order.address}`,
    `Jour souhaité : ${order.wish}`,
    "Merci !",
  ].join("\n");
}
