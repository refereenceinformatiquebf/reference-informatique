import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import { PUBLIC_BASE_URL } from "@/lib/public-url";
import { createQrMatrix } from "@/lib/qr";
import { formatCalendarDate, formatPeriod } from "./dates";
import { ATTESTATION_SIGNATORY, ATTESTATION_TEXTS, MAX_TOPICS } from "./model";
import type { AttestationView } from "./model";

/** Adresse de la page de vérification d'une attestation (QR code, PDF, e-mail). */
export function attestationVerificationUrl(code: string): string {
  return `${PUBLIC_BASE_URL}/verification/${code}`;
}

/** Adresse du PDF d'une attestation. */
export function attestationPdfUrl(code: string): string {
  return `${PUBLIC_BASE_URL}/api/attestations/${code}/pdf`;
}

// Charte Boulga AI : marine et bleu.
const MARINE = rgb(11 / 255, 31 / 255, 58 / 255);
const BLUE = rgb(21 / 255, 101 / 255, 192 / 255);
const BLUE_LIGHT = rgb(147 / 255, 197 / 255, 253 / 255);
const SOFT = rgb(71 / 255, 85 / 255, 105 / 255);
const LINE = rgb(203 / 255, 213 / 255, 225 / 255);
const WHITE = rgb(1, 1, 1);

// A4 paysage
const PAGE_WIDTH = 841.89;
const PAGE_HEIGHT = 595.28;
const CENTER_X = PAGE_WIDTH / 2;

let logoCache: Uint8Array | null | undefined;

/** Logo réduit (le fichier d'origine pèse 110 Ko) : disque d'abord, puis le vrai domaine,
 * sinon `null` : le PDF sort alors avec le seul nom de l'entreprise. */
async function loadLogo(): Promise<Uint8Array | null> {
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
 * c'est possible, sinon le caractère : l'attestation sort toujours.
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

function widthOf(font: PDFFont, text: string, size: number, spacing = 0) {
  return (
    font.widthOfTextAtSize(text, size) +
    spacing * Math.max(0, Array.from(text).length - 1)
  );
}

function drawCentered(
  page: PDFPage,
  font: PDFFont,
  rawText: string,
  y: number,
  size: number,
  color = MARINE,
  options: { spacing?: number; centerX?: number } = {},
) {
  const { spacing = 0, centerX = CENTER_X } = options;
  const text = toEncodable(font, rawText);
  let x = centerX - widthOf(font, text, size, spacing) / 2;
  if (spacing === 0) {
    page.drawText(text, { x, y, size, font, color });
    return;
  }
  for (const char of Array.from(text)) {
    page.drawText(char, { x, y, size, font, color });
    x += font.widthOfTextAtSize(char, size) + spacing;
  }
}

/** Réduit la taille de police jusqu'à ce que le texte tienne dans maxWidth. */
function fitSize(
  font: PDFFont,
  text: string,
  maxWidth: number,
  start: number,
  min: number,
) {
  let size = start;
  while (size > min && font.widthOfTextAtSize(text, size) > maxWidth) {
    size -= 0.5;
  }
  return size;
}

function truncateToWidth(
  font: PDFFont,
  text: string,
  size: number,
  maxWidth: number,
) {
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && font.widthOfTextAtSize(`${out}…`, size) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out.trimEnd()}…`;
}

function drawQr(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  box: number,
) {
  const pad = 5;
  page.drawRectangle({
    x: x - pad,
    y: y - pad,
    width: box + pad * 2,
    height: box + pad * 2,
    color: WHITE,
    borderColor: LINE,
    borderWidth: 1,
  });
  const qr = createQrMatrix(text);
  const cell = box / qr.size;
  for (let row = 0; row < qr.size; row++) {
    let col = 0;
    while (col < qr.size) {
      if (!qr.isDark(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < qr.size && qr.isDark(row, col)) col++;
      // Léger recouvrement : évite les micro-traits blancs entre modules selon le lecteur PDF.
      page.drawRectangle({
        x: x + start * cell,
        y: y + box - (row + 1) * cell - 0.2,
        width: (col - start) * cell + 0.2,
        height: cell + 0.2,
        color: MARINE,
      });
    }
  }
}

/** Cachet rectangulaire (la charte exclut les décors circulaires). */
function drawSeal(page: PDFPage, bold: PDFFont, year: string) {
  const width = 104;
  const height = 56;
  const left = CENTER_X - width / 2;
  const bottom = 84;
  const cx = CENTER_X;
  page.drawRectangle({
    x: left,
    y: bottom,
    width,
    height,
    color: MARINE,
    borderColor: BLUE,
    borderWidth: 2.5,
  });
  page.drawRectangle({
    x: left + 5,
    y: bottom + 5,
    width: width - 10,
    height: height - 10,
    borderColor: WHITE,
    borderWidth: 0.5,
    borderOpacity: 0.5,
  });
  drawCentered(page, bold, "RÉFÉRENCE INFORMATIQUE", bottom + 40, 5.4, WHITE, {
    spacing: 0.5,
    centerX: cx,
  });
  drawCentered(
    page,
    bold,
    ATTESTATION_TEXTS.seal,
    bottom + 22,
    13,
    BLUE_LIGHT,
    {
      spacing: 1.4,
      centerX: cx,
    },
  );
  drawCentered(page, bold, year, bottom + 10, 8, WHITE, {
    spacing: 1,
    centerX: cx,
  });
}

function drawBullet(
  page: PDFPage,
  regular: PDFFont,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
) {
  const size = 9;
  const line = truncateToWidth(
    regular,
    toEncodable(regular, text),
    size,
    maxWidth - 12,
  );
  page.drawRectangle({ x: x, y: y + 1.5, width: 4, height: 4, color: BLUE });
  page.drawText(line, { x: x + 12, y, size, font: regular, color: MARINE });
}

/**
 * Attestation de participation en PDF (A4 paysage), avec QR code de vérification
 * dessiné en vectoriel. Même approche que les autres PDF : pdf-lib, polices standard.
 */
export async function generateAttestationPdf(
  data: AttestationView,
): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const serifBold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const serifItalic = await doc.embedFont(StandardFonts.TimesRomanItalic);

  const topics = data.topics.slice(0, MAX_TOPICS);
  // Sans bloc « points abordés », le centre de la page resterait vide : le corps descend.
  const dy = topics.length === 0 ? -26 : 0;
  const verificationUrl = attestationVerificationUrl(data.code);
  const name = toEncodable(serifBold, data.fullName.trim());

  doc.setTitle(`Attestation ${data.code} — ${data.fullName}`);
  doc.setAuthor("Référence Informatique");
  doc.setSubject(
    `${data.formation} — ${formatPeriod(data.startDate, data.endDate)}`,
  );
  doc.setProducer("Référence Informatique");
  doc.setCreator("Référence Informatique");

  // Cadre : double filet marine / bleu et quatre ornements d'angle.
  const outer = 18;
  const inner = 28;
  page.drawRectangle({
    x: outer,
    y: outer,
    width: PAGE_WIDTH - outer * 2,
    height: PAGE_HEIGHT - outer * 2,
    borderColor: MARINE,
    borderWidth: 3,
  });
  page.drawRectangle({
    x: inner,
    y: inner,
    width: PAGE_WIDTH - inner * 2,
    height: PAGE_HEIGHT - inner * 2,
    borderColor: BLUE,
    borderWidth: 0.9,
  });
  for (const [cx, cy] of [
    [inner, inner],
    [PAGE_WIDTH - inner, inner],
    [inner, PAGE_HEIGHT - inner],
    [PAGE_WIDTH - inner, PAGE_HEIGHT - inner],
  ]) {
    page.drawRectangle({
      x: cx - 5,
      y: cy - 5,
      width: 10,
      height: 10,
      color: BLUE,
    });
  }

  // En-tête : logo et nom de l'entreprise.
  const logoBytes = await loadLogo();
  let logo: PDFImage | null = null;
  if (logoBytes) {
    try {
      logo = await doc.embedPng(logoBytes);
    } catch {
      logo = null;
    }
  }
  if (logo) {
    const logoHeight = 40;
    const logoWidth = (logo.width / logo.height) * logoHeight;
    page.drawImage(logo, {
      x: CENTER_X - logoWidth / 2,
      y: 520,
      width: logoWidth,
      height: logoHeight,
    });
    drawCentered(page, bold, "RÉFÉRENCE INFORMATIQUE", 505, 9, MARINE, {
      spacing: 2.4,
    });
  } else {
    drawCentered(page, bold, "RÉFÉRENCE INFORMATIQUE", 528, 15, MARINE, {
      spacing: 2.4,
    });
  }

  drawCentered(page, bold, ATTESTATION_TEXTS.title, 470, 25, MARINE, {
    spacing: 3,
  });
  page.drawRectangle({
    x: CENTER_X - 36,
    y: 454,
    width: 72,
    height: 2.5,
    color: BLUE,
  });

  // Bénéficiaire
  drawCentered(
    page,
    serifItalic,
    ATTESTATION_TEXTS.intro,
    424 + dy,
    13.5,
    SOFT,
  );
  const nameSize = fitSize(serifBold, name, 640, 42, 20);
  drawCentered(page, serifBold, name, 380 + dy, nameSize, MARINE);
  page.drawRectangle({
    x: CENTER_X - 215,
    y: 366 + dy,
    width: 430,
    height: 1,
    color: BLUE,
  });

  // Formation
  drawCentered(page, regular, ATTESTATION_TEXTS.verb, 342 + dy, 12, SOFT);
  const formationLabel = toEncodable(bold, `« ${data.formation.trim()} »`);
  drawCentered(
    page,
    bold,
    formationLabel,
    314 + dy,
    fitSize(bold, formationLabel, 640, 22, 12),
    MARINE,
  );
  drawCentered(
    page,
    regular,
    `Formation ${formatPeriod(data.startDate, data.endDate)}`,
    290 + dy,
    10.5,
    MARINE,
  );
  if (data.duration?.trim()) {
    drawCentered(
      page,
      regular,
      `Durée : ${data.duration.trim()}`,
      275 + dy,
      10,
      SOFT,
    );
  }

  // Points abordés
  if (topics.length > 0) {
    drawCentered(page, bold, "POINTS ABORDÉS", 248, 7.5, BLUE, { spacing: 2 });
    const columnWidth = 300;
    const leftX = CENTER_X - columnWidth - 14;
    const rightX = CENTER_X + 14;
    const perColumn = Math.ceil(topics.length / 2);
    topics.forEach((topic, index) => {
      const column = index < perColumn ? 0 : 1;
      const row = column === 0 ? index : index - perColumn;
      drawBullet(
        page,
        regular,
        topic,
        column === 0 ? leftX : rightX,
        231 - row * 15,
        columnWidth,
      );
    });
  }

  // Bas de page : QR et code | cachet | signature
  const qrBox = 70;
  const qrX = 66;
  const qrY = 72;
  drawQr(page, verificationUrl, qrX, qrY, qrBox);

  const infoX = qrX + qrBox + 18;
  page.drawText("VÉRIFIER L'AUTHENTICITÉ", {
    x: infoX,
    y: 134,
    size: 7.5,
    font: bold,
    color: BLUE,
  });
  page.drawText("Scannez le QR code ou ouvrez :", {
    x: infoX,
    y: 122,
    size: 8,
    font: regular,
    color: SOFT,
  });
  page.drawText("reference-informatique.com/verification", {
    x: infoX,
    y: 111,
    size: 8,
    font: bold,
    color: MARINE,
  });
  page.drawText("puis saisissez ce code :", {
    x: infoX,
    y: 99,
    size: 8,
    font: regular,
    color: SOFT,
  });
  page.drawText(data.code, {
    x: infoX,
    y: 82,
    size: 13,
    font: bold,
    color: MARINE,
  });

  drawSeal(page, bold, data.issuedOn.slice(0, 4));

  const signatureWidth = 190;
  const signatureCenter = PAGE_WIDTH - 66 - signatureWidth / 2;
  drawCentered(
    page,
    regular,
    `Délivré le ${formatCalendarDate(data.issuedOn)}`,
    152,
    9.5,
    SOFT,
    { centerX: signatureCenter },
  );
  page.drawRectangle({
    x: signatureCenter - signatureWidth / 2,
    y: 94,
    width: signatureWidth,
    height: 0.8,
    color: MARINE,
  });
  drawCentered(page, bold, ATTESTATION_SIGNATORY.role, 80, 10.5, MARINE, {
    centerX: signatureCenter,
  });
  drawCentered(page, regular, ATTESTATION_SIGNATORY.organisation, 68, 8, SOFT, {
    centerX: signatureCenter,
  });

  drawCentered(page, regular, ATTESTATION_TEXTS.legal, 42, 7, SOFT);

  return Buffer.from(await doc.save());
}
