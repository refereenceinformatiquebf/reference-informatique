import { z } from "zod";
import { isIsoDay } from "./dates";

export const MAX_TOPICS = 8;

/** Signature imprimée : l'entreprise elle-même, jamais une personne. */
export const ATTESTATION_SIGNATORY = {
  role: "La Direction",
  organisation: "Référence Informatique",
} as const;

export const ATTESTATION_TEXTS = {
  title: "ATTESTATION DE PARTICIPATION",
  intro: "Cette attestation est délivrée à",
  verb: "a participé à la formation",
  seal: "ATTESTÉ",
  legal:
    "Cette attestation certifie la participation à une formation dispensée par Référence Informatique. Elle ne constitue pas un diplôme d'État.",
} as const;

/** Une rubrique par ligne dans le formulaire ↔ tableau en base. */
export function parseTopics(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Caractères que les polices du PDF (WinAnsi / Windows-1252) savent écrire. Au-delà
 * (lettres arabes, emojis…), ils sont retirés du PDF : le formulaire avertit avant,
 * l'attestation sort toujours, jamais d'erreur 500.
 */
const PRINTABLE_RANGES: [number, number][] = [
  [0x20, 0x7e],
  [0xa0, 0xff],
  [0x152, 0x153],
  [0x160, 0x161],
  [0x178, 0x178],
  [0x17d, 0x17e],
  [0x192, 0x192],
  [0x2c6, 0x2c6],
  [0x2dc, 0x2dc],
  [0x2013, 0x2014],
  [0x2018, 0x201a],
  [0x201c, 0x201e],
  [0x2020, 0x2022],
  [0x2026, 0x2026],
  [0x2030, 0x2030],
  [0x2039, 0x203a],
  [0x20ac, 0x20ac],
  [0x2122, 0x2122],
];

export function hasUnprintableChars(text: string): boolean {
  return Array.from(text).some((char) => {
    const code = char.codePointAt(0)!;
    if (code === 10) return false;
    return !PRINTABLE_RANGES.some(([from, to]) => code >= from && code <= to);
  });
}

const isoDay = z.string().refine(isIsoDay, { error: "Date invalide." });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `${max} caractères au maximum.` })
    .optional()
    .transform((value) => value || null);

const optionalEmail = z
  .string()
  .trim()
  .max(160)
  .optional()
  .transform((value) => (value ? value.toLowerCase() : null))
  .refine(
    (value) => value === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    {
      error: "Adresse e-mail invalide.",
    },
  );

const optionalUuid = z
  .string()
  .optional()
  .transform((value) => value || null)
  .refine((value) => value === null || /^[0-9a-f-]{36}$/i.test(value), {
    error: "Identifiant invalide.",
  });

export const attestationInputSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, { error: "Nom complet requis." })
      .max(120, { error: "120 caractères au maximum." }),
    email: optionalEmail,
    formation: z
      .string()
      .trim()
      .min(2, { error: "Intitulé de la formation requis." })
      .max(200, { error: "200 caractères au maximum." }),
    duration: optionalText(120),
    topics: z
      .array(z.string().trim().min(1).max(160))
      .max(MAX_TOPICS, { error: `${MAX_TOPICS} points abordés au maximum.` }),
    startDate: isoDay,
    endDate: isoDay,
    issuedOn: isoDay,
    profileId: optionalUuid,
    productId: optionalUuid,
  })
  .refine((value) => value.endDate >= value.startDate, {
    error: "La date de fin doit être après la date de début.",
    path: ["endDate"],
  })
  .refine((value) => value.issuedOn >= value.startDate, {
    error:
      "La date de délivrance ne peut pas précéder le début de la formation.",
    path: ["issuedOn"],
  });

export type AttestationInput = z.output<typeof attestationInputSchema>;

/** Ce que le PDF et la page de vérification affichent : aucune donnée de contact. */
export type AttestationView = {
  code: string;
  fullName: string;
  formation: string;
  duration: string | null;
  topics: string[];
  startDate: string;
  endDate: string;
  issuedOn: string;
  status: "VALIDE" | "REVOQUE";
};
