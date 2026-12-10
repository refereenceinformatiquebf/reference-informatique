import "server-only";
import {
  PDFDocument,
  StandardFonts,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import {
  PDF_COLORS as C,
  loadLogo,
  toEncodable,
  truncateToWidth,
  widthOf,
} from "@/lib/pdf/common";
import { formatDate, formatPrice } from "@/lib/format";
import { SITE } from "@/lib/site";
import {
  linesOfMonth,
  monthLabel,
  percentLabel,
  type CommissionPayout,
  type MonthRow,
  type StatementLine,
} from "./commission";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 44;
const CONTENT = PAGE_WIDTH - MARGIN * 2;
const BOTTOM = 70;

export type CommissionPdfInput = {
  assistant: { name: string; email: string | null };
  month: string;
  row: MonthRow;
  lines: readonly StatementLine[];
  payouts: readonly CommissionPayout[];
  currentRateBp: number;
  /** Date d'édition du document. */
  issuedAt: Date;
  companyName?: string;
};

/**
 * Relevé de commission d'un mois (A4 portrait) : synthèse, détail des lignes (une par commande payée
 * ou client WhatsApp), versements du mois et solde. Document informatif : ce n'est pas une facture.
 * Même charte que les reçus.
 */
export async function generateCommissionPdf(
  input: CommissionPdfInput,
): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const company = input.companyName ?? SITE.name;
  const monthName = monthLabel(input.month);

  doc.setTitle(`Relevé de commission — ${monthName}`);
  doc.setAuthor(company);
  doc.setSubject(`Commission de ${input.assistant.name}`);
  doc.setProducer(company);
  doc.setCreator(company);

  let logo: PDFImage | null = null;
  const logoBytes = await loadLogo();
  if (logoBytes) {
    try {
      logo = await doc.embedPng(logoBytes);
    } catch {
      logo = null;
    }
  }

  const pages: PDFPage[] = [];
  let page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  pages.push(page);
  let y = PAGE_HEIGHT;

  const put = (
    value: string,
    x: number,
    yy: number,
    size: number,
    font: PDFFont,
    color = C.marine,
  ) => page.drawText(toEncodable(font, value), { x, y: yy, size, font, color });
  const putRight = (
    value: string,
    right: number,
    yy: number,
    size: number,
    font: PDFFont,
    color = C.marine,
  ) => {
    const encoded = toEncodable(font, value);
    page.drawText(encoded, {
      x: right - widthOf(font, encoded, size),
      y: yy,
      size,
      font,
      color,
    });
  };
  const money = (amount: number) => formatPrice(amount).replace(/[  ]/g, " ");

  /* --- bandeau --- */
  const band = 92;
  page.drawRectangle({
    x: 0,
    y: PAGE_HEIGHT - band,
    width: PAGE_WIDTH,
    height: band,
    color: C.marine,
  });
  const badge = { x: MARGIN, y: PAGE_HEIGHT - band + 20, size: 52 };
  page.drawRectangle({
    x: badge.x,
    y: badge.y,
    width: badge.size,
    height: badge.size,
    color: C.white,
  });
  if (logo) {
    const w = badge.size - 12;
    const h = (logo.height / logo.width) * w;
    page.drawImage(logo, {
      x: badge.x + 6,
      y: badge.y + (badge.size - h) / 2,
      width: w,
      height: h,
    });
  }
  put(
    company.toUpperCase(),
    badge.x + badge.size + 14,
    badge.y + 30,
    11,
    bold,
    C.white,
  );
  put(
    "Relevé de commission",
    badge.x + badge.size + 14,
    badge.y + 10,
    17,
    bold,
    C.white,
  );
  putRight(
    monthName.charAt(0).toUpperCase() + monthName.slice(1),
    PAGE_WIDTH - MARGIN,
    badge.y + 30,
    13,
    bold,
    C.white,
  );
  putRight(
    `Édité le ${formatDate(input.issuedAt)}`,
    PAGE_WIDTH - MARGIN,
    badge.y + 12,
    9,
    regular,
    C.blueLight,
  );
  y = PAGE_HEIGHT - band - 28;

  /* --- identité --- */
  put("ASSISTANT", MARGIN, y, 8, bold, C.faint);
  put(input.assistant.name, MARGIN, y - 15, 13, bold);
  if (input.assistant.email)
    put(input.assistant.email, MARGIN, y - 29, 9, regular, C.soft);
  put("TAUX EN VIGUEUR", PAGE_WIDTH - MARGIN - 130, y, 8, bold, C.faint);
  put(
    percentLabel(input.currentRateBp),
    PAGE_WIDTH - MARGIN - 130,
    y - 17,
    15,
    bold,
    C.blue,
  );
  y -= 56;

  /* --- synthèse --- */
  const boxes: [string, string, boolean?][] = [
    ["Commandes manuelles payées", money(input.row.manual)],
    ["Clients WhatsApp", money(input.row.whatsapp)],
    ["Chiffre d'affaires du mois", money(input.row.base)],
    ["Commission du mois", money(input.row.commission), true],
  ];
  const boxWidth = (CONTENT - 3 * 8) / 4;
  boxes.forEach(([label, value, strong], i) => {
    const x = MARGIN + i * (boxWidth + 8);
    page.drawRectangle({
      x,
      y: y - 50,
      width: boxWidth,
      height: 56,
      color: strong ? C.marine : C.tint,
    });
    put(
      truncateToWidth(regular, label, 7.5, boxWidth - 12),
      x + 7,
      y - 12,
      7.5,
      regular,
      strong ? C.blueLight : C.soft,
    );
    put(
      truncateToWidth(bold, value, 11, boxWidth - 12),
      x + 7,
      y - 33,
      11,
      bold,
      strong ? C.white : C.marine,
    );
  });
  y -= 74;

  /* --- tableau des lignes --- */
  // Colonnes : positions de départ (texte à gauche) et bords DROITS (montants alignés à droite).
  // Largeurs prévues pour « 109 500 F CFA » en 8 points ; rien ne se chevauche.
  const cols = {
    date: MARGIN + 6,
    type: MARGIN + 64,
    label: MARGIN + 120,
    amountRight: PAGE_WIDTH - MARGIN - 128,
    rateRight: PAGE_WIDTH - MARGIN - 92,
    commissionRight: PAGE_WIDTH - MARGIN - 6,
  };
  /** AAAA-MM-JJ → JJ/MM/AAAA (court : la colonne est étroite). */
  const shortDate = (iso: string) =>
    `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  const header = () => {
    page.drawRectangle({
      x: MARGIN,
      y: y - 6,
      width: CONTENT,
      height: 18,
      color: C.marine,
    });
    put("DATE", cols.date, y, 7.5, bold, C.white);
    put("TYPE", cols.type, y, 7.5, bold, C.white);
    put("DÉSIGNATION", cols.label, y, 7.5, bold, C.white);
    putRight("MONTANT", cols.amountRight, y, 7.5, bold, C.white);
    putRight("TAUX", cols.rateRight, y, 7.5, bold, C.white);
    putRight("COMMISSION", cols.commissionRight, y, 7.5, bold, C.white);
    y -= 20;
  };
  const newPage = () => {
    page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    pages.push(page);
    y = PAGE_HEIGHT - MARGIN;
    put(
      `Relevé de commission — ${monthName} — ${input.assistant.name}`,
      MARGIN,
      y,
      9,
      bold,
      C.soft,
    );
    y -= 26;
    header();
  };

  put("Détail du mois", MARGIN, y, 11, bold);
  y -= 20;
  header();

  const monthRows = linesOfMonth(input.lines, input.month);
  if (monthRows.length === 0) {
    put("Aucune vente ce mois-ci.", MARGIN + 6, y - 4, 9, regular, C.soft);
    y -= 26;
  }
  monthRows.forEach((line, index) => {
    if (y < BOTTOM + 20) newPage();
    if (index % 2 === 0)
      page.drawRectangle({
        x: MARGIN,
        y: y - 6,
        width: CONTENT,
        height: 16,
        color: C.tint,
      });
    put(shortDate(line.date), cols.date, y - 1, 8, regular, C.soft);
    put(
      line.kind === "COMMANDE" ? "Commande" : "WhatsApp",
      cols.type,
      y - 1,
      8,
      regular,
      C.soft,
    );
    put(
      truncateToWidth(
        regular,
        line.label,
        8,
        cols.amountRight - 66 - cols.label,
      ),
      cols.label,
      y - 1,
      8,
      regular,
    );
    putRight(money(line.amount), cols.amountRight, y - 1, 8, regular);
    putRight(
      percentLabel(line.rateBp),
      cols.rateRight,
      y - 1,
      8,
      regular,
      C.soft,
    );
    putRight(money(line.commission), cols.commissionRight, y - 1, 8, bold);
    y -= 16;
  });

  if (y < BOTTOM + 40) newPage();
  y -= 6;
  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: PAGE_WIDTH - MARGIN, y },
    thickness: 0.8,
    color: C.line,
  });
  y -= 15;
  put("Total du mois", cols.label, y, 9, bold);
  putRight(money(input.row.base), cols.amountRight, y, 9, bold);
  putRight(
    money(input.row.commission),
    cols.commissionRight,
    y,
    9,
    bold,
    C.blue,
  );
  y -= 30;

  /* --- versements --- */
  if (y < BOTTOM + 90) newPage();
  put("Versements du mois", MARGIN, y, 11, bold);
  y -= 18;
  const monthPayouts = input.payouts.filter(
    (payout) =>
      !payout.voidedAt &&
      payout.paidOn.toISOString().slice(0, 7) === input.month,
  );
  if (monthPayouts.length === 0) {
    put("Aucun versement ce mois-ci.", MARGIN + 6, y, 9, regular, C.soft);
    y -= 20;
  }
  for (const payout of monthPayouts) {
    if (y < BOTTOM + 20) newPage();
    put(
      shortDate(payout.paidOn.toISOString().slice(0, 10)),
      MARGIN + 6,
      y,
      8.5,
      regular,
      C.soft,
    );
    put(payout.method ?? "—", MARGIN + 70, y, 8.5, regular);
    put(
      truncateToWidth(regular, payout.note ?? "", 8.5, 230),
      MARGIN + 150,
      y,
      8.5,
      regular,
      C.soft,
    );
    putRight(money(payout.amount), PAGE_WIDTH - MARGIN - 4, y, 8.5, bold);
    y -= 16;
  }
  y -= 12;

  /* --- solde --- */
  if (y < BOTTOM + 50) newPage();
  const advance = input.row.balance < 0;
  page.drawRectangle({
    x: MARGIN,
    y: y - 34,
    width: CONTENT,
    height: 44,
    color: advance ? C.tint : C.marine,
  });
  put(
    advance
      ? "Avance déjà versée (à déduire)"
      : "Reste à verser à la fin du mois",
    MARGIN + 12,
    y - 8,
    9,
    bold,
    advance ? C.marine : C.blueLight,
  );
  putRight(
    money(Math.abs(input.row.balance)),
    PAGE_WIDTH - MARGIN - 12,
    y - 24,
    16,
    bold,
    advance ? C.marine : C.white,
  );

  /* --- pied de page sur chaque page --- */
  pages.forEach((p, index) => {
    const note =
      "Document informatif établi par " +
      company +
      " : il ne constitue pas une facture.";
    p.drawText(toEncodable(regular, note), {
      x: MARGIN,
      y: 34,
      size: 7.5,
      font: regular,
      color: C.faint,
    });
    const label = `Page ${index + 1} / ${pages.length}`;
    p.drawText(toEncodable(regular, label), {
      x: PAGE_WIDTH - MARGIN - widthOf(regular, label, 7.5),
      y: 34,
      size: 7.5,
      font: regular,
      color: C.faint,
    });
  });

  return Buffer.from(await doc.save());
}
