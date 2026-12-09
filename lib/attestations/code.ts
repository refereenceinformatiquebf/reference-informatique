import { randomInt } from "node:crypto";

/**
 * Code public d'une attestation : « RI-2026-K7M3QX ». La partie aléatoire est
 * tirée avec `crypto` (jamais Math.random) et n'est pas séquentielle : on ne peut
 * pas deviner l'attestation d'un autre en incrémentant un numéro.
 *
 * Alphabet sans 0/O ni 1/I/L : le code se lit et se retape à la main sans doute.
 */
export const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const RANDOM_LENGTH = 6;

const CODE_REGEX = /^RI-\d{4}-[A-Z0-9]{6}$/;

/** 1re passe : le code tel qu'écrit, séparateurs quelconques, précédé de n'importe quoi
 * (« N° », « Code : », une adresse entière) et sans caractère alphanumérique collé derrière. */
const CODE_IN_TEXT = /RI[^A-Z0-9]*(\d{4})[^A-Z0-9]*([A-Z0-9]{6})(?![A-Z0-9])/;
/** 2e passe : séparateurs placés n'importe où, y compris au milieu des 6 caractères (« K7M 3QX »). */
const CODE_COMPACT = /^[A-Z]{0,10}RI(\d{4})([A-Z0-9]{6})$/;

export function generateAttestationCode(
  year: number,
  pick: (max: number) => number = randomInt,
): string {
  let random = "";
  for (let i = 0; i < RANDOM_LENGTH; i++) {
    random += CODE_ALPHABET[pick(CODE_ALPHABET.length)];
  }
  return `RI-${year}-${random}`;
}

export function isAttestationCode(code: string): boolean {
  return CODE_REGEX.test(code);
}

/**
 * Retrouve le code canonique dans une saisie humaine : « N° RI-2026-K7M3QX »,
 * « ri 2026 k7m3qx », « RI2026K7M3QX » ou l'adresse complète collée depuis
 * WhatsApp donnent le même résultat. Sans cela, un client qui recopie le « N° »
 * imprimé verrait « introuvable » pour une attestation pourtant authentique.
 */
export function extractAttestationCode(input: string): string | null {
  const text = input.toUpperCase();
  const found =
    text.match(CODE_IN_TEXT) ??
    text.replace(/[^A-Z0-9]/g, "").match(CODE_COMPACT);
  return found ? `RI-${found[1]}-${found[2]}` : null;
}

/** Code tiré d'un segment d'adresse (peut être encodé en pourcentage). */
export function normalizeAttestationCode(raw: string): string | null {
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // Pourcentage mal formé : on garde la valeur brute, la recherche échouera proprement.
  }
  return extractAttestationCode(decoded);
}
