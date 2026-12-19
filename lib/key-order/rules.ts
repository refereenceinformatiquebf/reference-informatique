/**
 * Commande de la clé de formations depuis sa page de vente : règles PURES (ni base ni réseau), partagées
 * par le formulaire, l'action serveur, les e-mails à l'équipe et les tests.
 */
import { z } from "zod";
import { addDays, dateOf, isDay, type Day } from "@/lib/availability/rules";
import { MAX_KEY_QUANTITY } from "@/lib/validations/order";
import { BF_CITIES, OTHER_CITY } from "./city";

export { KEY_PATH, KEY_SLUG } from "./path";

export { BF_CITIES, OTHER_CITY };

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

export type KeyOrderInput = {
  firstName: string;
  lastName: string;
  /** Huit chiffres, sans indicatif. */
  phone: string;
  city: string;
  address: string;
  wish: DeliveryWish;
  quantity: number;
  email: string | null;
};

export type KeyOrderField =
  | "firstName"
  | "lastName"
  | "phone"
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
        .refine((value) => parseBurkinaPhone(value) !== null, {
          error:
            "Indiquez un numéro WhatsApp du Burkina Faso (8 chiffres, par exemple 70 12 34 56).",
        })
        .transform((value) => parseBurkinaPhone(value) as string),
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
    .transform((value): KeyOrderInput => ({
      firstName: value.firstName,
      lastName: value.lastName,
      phone: value.phone,
      city: value.city === OTHER_CITY ? (value.otherCity ?? "") : value.city,
      address: value.address,
      wish:
        value.when === "date"
          ? { kind: "date", day: value.date as Day }
          : { kind: "asap" },
      quantity: value.quantity,
      email: value.email,
    }));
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

/** « le plus tôt possible » ou « le samedi 27 décembre 2026 ». */
export function wishLabel(wish: DeliveryWish): string {
  return wish.kind === "asap"
    ? "le plus tôt possible"
    : `le ${longDayLabel(wish.day)}`;
}

/** Première ligne de la note de la commande : c'est là que l'équipe lit le jour voulu. */
export const WISH_NOTE_PREFIX = "Livraison souhaitée : ";
export const wishNote = (wish: DeliveryWish) =>
  `${WISH_NOTE_PREFIX}${wishLabel(wish)}.`;

/** Relit le jour voulu dans la note d'une commande (affichage en administration). */
export function wishFromNote(note: string | null | undefined): string | null {
  const line = note
    ?.split("\n")
    .find((item) => item.startsWith(WISH_NOTE_PREFIX));
  return line ? line.slice(WISH_NOTE_PREFIX.length).replace(/\.$/, "") : null;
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
