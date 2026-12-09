import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { rgb, type PDFFont } from "pdf-lib";
import { PUBLIC_BASE_URL } from "@/lib/public-url";

/** Charte Boulga AI : marine et bleu (valeurs identiques aux jetons du site). */
export const PDF_COLORS = {
  marine: rgb(11 / 255, 31 / 255, 58 / 255),
  blue: rgb(21 / 255, 101 / 255, 192 / 255),
  blueLight: rgb(147 / 255, 197 / 255, 253 / 255),
  tint: rgb(238 / 255, 244 / 255, 252 / 255),
  soft: rgb(71 / 255, 85 / 255, 105 / 255),
  faint: rgb(100 / 255, 116 / 255, 139 / 255),
  line: rgb(203 / 255, 213 / 255, 225 / 255),
  white: rgb(1, 1, 1),
  success: rgb(22 / 255, 101 / 255, 52 / 255),
  successTint: rgb(220 / 255, 252 / 255, 231 / 255),
} as const;

let logoCache: Uint8Array | null | undefined;

/**
 * Logo réduit (le fichier d'origine pèse 110 Ko) : disque d'abord, puis le vrai domaine,
 * sinon `null` : le PDF sort alors avec le seul nom de l'entreprise.
 */
export async function loadLogo(): Promise<Uint8Array | null> {
  if (logoCache !== undefined) return logoCache;
  let source: Buffer | null = null;
  try {
    source = await readFile(
      path.join(process.cwd(), "public", "brand", "logo-icon.png"),
    );
  } catch {
    try {
      const response = await fetch(`${PUBLIC_BASE_URL}/brand/logo-icon.png`, {
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) source = Buffer.from(await response.arrayBuffer());
    } catch {
      source = null;
    }
  }
  if (!source) return null;
  try {
    logoCache = new Uint8Array(
      await sharp(source).resize({ width: 320 }).png().toBuffer(),
    );
  } catch {
    logoCache = null;
  }
  return logoCache;
}

/**
 * Les polices PDF standard n'encodent que WinAnsi : un nom avec un caractère hors de
 * ce jeu (lettres arabes, « ɛ »…) ferait planter drawText. On retire l'accent quand
 * c'est possible, sinon le caractère : le document sort toujours.
 */
export function toEncodable(font: PDFFont, text: string): string {
  const supported = new Set(font.getCharacterSet());
  let out = "";
  for (const char of Array.from(text.replace(/[   ]/g, " "))) {
    if (supported.has(char.codePointAt(0)!)) {
      out += char;
      continue;
    }
    const stripped = char.normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (
      stripped &&
      Array.from(stripped).every((c) => supported.has(c.codePointAt(0)!))
    ) {
      out += stripped;
    }
  }
  return out.replace(/ {2,}/g, " ").trim();
}

export function widthOf(
  font: PDFFont,
  text: string,
  size: number,
  spacing = 0,
): number {
  return (
    font.widthOfTextAtSize(text, size) +
    spacing * Math.max(0, Array.from(text).length - 1)
  );
}

/** Réduit la taille de police jusqu'à ce que le texte tienne dans maxWidth. */
export function fitSize(
  font: PDFFont,
  text: string,
  maxWidth: number,
  start: number,
  min: number,
): number {
  let size = start;
  while (size > min && font.widthOfTextAtSize(text, size) > maxWidth) {
    size -= 0.5;
  }
  return size;
}

export function truncateToWidth(
  font: PDFFont,
  text: string,
  size: number,
  maxWidth: number,
): string {
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && font.widthOfTextAtSize(`${out}…`, size) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out.trimEnd()}…`;
}

/** Coupe un texte en lignes de largeur maximale `maxWidth` (aux espaces ; un mot trop long est tronqué). */
export function wrapText(
  font: PDFFont,
  rawText: string,
  size: number,
  maxWidth: number,
): string[] {
  const words = toEncodable(font, rawText).split(" ").filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(trial, size) <= maxWidth) {
      line = trial;
      continue;
    }
    if (line) lines.push(line);
    line = truncateToWidth(font, word, size, maxWidth);
  }
  if (line) lines.push(line);
  return lines;
}
