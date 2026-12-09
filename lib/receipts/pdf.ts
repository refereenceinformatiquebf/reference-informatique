import "server-only";
import {
  PDFDocument,
  StandardFonts,
  type PDFFont,
  type PDFImage,
} from "pdf-lib";
import {
  PDF_COLORS as C,
  loadLogo,
  toEncodable,
  truncateToWidth,
  widthOf,
  wrapText,
} from "@/lib/pdf/common";
import { formatDate, formatPrice } from "@/lib/format";
import { displayPhone } from "@/lib/phone";
import type { ReceiptData } from "./model";

// A4 portrait
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

/** Le prix, espaces insécables ramenés à des espaces simples (police standard). */
const money = (amount: number) => formatPrice(amount);

/**
 * Reçu de paiement en PDF (A4 portrait). Même approche que les autres documents :
 * pdf-lib, polices standard, charte marine et bleu. Le document ne prétend pas être
 * une facture fiscale : il atteste d'un paiement, et ne cite RCCM et IFU que s'ils
 * sont renseignés.
 */
export async function generateReceiptPdf(data: ReceiptData): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  doc.setTitle(`Reçu ${data.number}`);
  doc.setAuthor(data.company.name);
  const refLabel = data.refLabel ?? "Commande";
  doc.setSubject(
    `Reçu de paiement — ${refLabel.toLowerCase()} ${data.orderRef}`,
  );
  doc.setProducer(data.company.name);
  doc.setCreator(data.company.name);

  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    font: PDFFont,
    color = C.marine,
  ) => {
    page.drawText(toEncodable(font, value), { x, y, size, font, color });
  };
  const textRight = (
    value: string,
    right: number,
    y: number,
    size: number,
    font: PDFFont,
    color = C.marine,
  ) => {
    const encoded = toEncodable(font, value);
    page.drawText(encoded, {
      x: right - widthOf(font, encoded, size),
      y,
      size,
      font,
      color,
    });
  };
  /** Écrit des lignes une à une et renvoie l'ordonnée de la ligne suivante. */
  const paragraph = (
    value: string,
    x: number,
    y: number,
    size: number,
    font: PDFFont,
    maxWidth: number,
    color = C.soft,
    lead = size + 4,
  ) => {
    let cursor = y;
    for (const line of wrapText(font, value, size, maxWidth)) {
      page.drawText(line, { x, y: cursor, size, font, color });
      cursor -= lead;
    }
    return cursor;
  };

  // --- Bandeau marine : logo, titre, numéro et date ---------------------------
  const bandHeight = 100;
  page.drawRectangle({
    x: 0,
    y: PAGE_HEIGHT - bandHeight,
    width: PAGE_WIDTH,
    height: bandHeight,
    color: C.marine,
  });
  let logo: PDFImage | null = null;
  const logoBytes = await loadLogo();
  if (logoBytes) {
    try {
      logo = await doc.embedPng(logoBytes);
    } catch {
      logo = null;
    }
  }
  const badge = { x: MARGIN, y: PAGE_HEIGHT - bandHeight + 22, size: 56 };
  page.drawRectangle({
    x: badge.x,
    y: badge.y,
    width: badge.size,
    height: badge.size,
    color: C.white,
  });
  if (logo) {
    const width = badge.size - 12;
    const height = (logo.height / logo.width) * width;
    page.drawImage(logo, {
      x: badge.x + 6,
      y: badge.y + (badge.size - height) / 2,
      width,
      height,
    });
  }
  text(
    data.company.name.toUpperCase(),
    badge.x + badge.size + 14,
    badge.y + 30,
    11,
    bold,
    C.white,
  );
  text(
    "Reçu de paiement",
    badge.x + badge.size + 14,
    badge.y + 12,
    9,
    regular,
    C.blueLight,
  );

  textRight(
    "REÇU DE PAIEMENT",
    PAGE_WIDTH - MARGIN,
    PAGE_HEIGHT - 38,
    15,
    bold,
    C.white,
  );
  textRight(
    `N° ${data.number}`,
    PAGE_WIDTH - MARGIN,
    PAGE_HEIGHT - 58,
    11,
    bold,
    C.blueLight,
  );
  textRight(
    `Payé le ${formatDate(data.paidAt)}`,
    PAGE_WIDTH - MARGIN,
    PAGE_HEIGHT - 76,
    9,
    regular,
    C.white,
  );

  // --- Deux blocs : émetteur et client ---------------------------------------
  let y = PAGE_HEIGHT - bandHeight - 38;
  const colWidth = CONTENT_WIDTH / 2 - 14;
  const rightX = MARGIN + CONTENT_WIDTH / 2 + 14;

  text("ÉMIS PAR", MARGIN, y, 7.5, bold, C.blue);
  text("REÇU DE", rightX, y, 7.5, bold, C.blue);
  y -= 18;

  let leftY = y;
  text(data.company.name, MARGIN, leftY, 11, bold);
  leftY -= 15;
  if (data.company.legalForm) {
    leftY = paragraph(
      data.company.legalForm,
      MARGIN,
      leftY,
      9,
      regular,
      colWidth,
    );
  }
  if (data.company.address) {
    leftY = paragraph(
      data.company.address,
      MARGIN,
      leftY,
      9,
      regular,
      colWidth,
    );
  }
  if (data.company.email) {
    leftY = paragraph(data.company.email, MARGIN, leftY, 9, regular, colWidth);
  }
  leftY = paragraph(data.company.phone, MARGIN, leftY, 9, regular, colWidth);
  leftY = paragraph(data.company.website, MARGIN, leftY, 9, regular, colWidth);

  let rightY = y;
  rightY = paragraph(
    data.client.name,
    rightX,
    rightY,
    11,
    bold,
    colWidth,
    C.marine,
    15,
  );
  if (data.client.email) {
    rightY = paragraph(data.client.email, rightX, rightY, 9, regular, colWidth);
  }
  if (data.client.phone) {
    rightY = paragraph(
      displayPhone(data.client.phone) || data.client.phone,
      rightX,
      rightY,
      9,
      regular,
      colWidth,
    );
  }
  y = Math.min(leftY, rightY) - 14;

  text(`${refLabel} n° ${data.orderRef}`, MARGIN, y, 9, bold, C.soft);
  y -= 26;

  // --- Tableau des lignes ----------------------------------------------------
  const cols = {
    label: MARGIN + 10,
    qty: MARGIN + CONTENT_WIDTH - 210,
    unit: MARGIN + CONTENT_WIDTH - 100,
    total: MARGIN + CONTENT_WIDTH - 10,
  };
  page.drawRectangle({
    x: MARGIN,
    y: y - 8,
    width: CONTENT_WIDTH,
    height: 26,
    color: C.tint,
  });
  text("DÉSIGNATION", cols.label, y, 8, bold, C.blue);
  textRight("QTÉ", cols.qty + 20, y, 8, bold, C.blue);
  textRight("PRIX UNITAIRE", cols.unit, y, 8, bold, C.blue);
  textRight("MONTANT", cols.total, y, 8, bold, C.blue);
  y -= 30;

  const labelWidth = cols.qty - cols.label - 30;
  for (const line of data.lines) {
    const labelLines = wrapText(regular, line.label, 10, labelWidth);
    const rowTop = y;
    labelLines.forEach((part, index) => {
      page.drawText(part, {
        x: cols.label,
        y: rowTop - index * 14,
        size: 10,
        font: index === 0 ? bold : regular,
        color: C.marine,
      });
    });
    textRight(String(line.quantity), cols.qty + 20, rowTop, 10, regular);
    textRight(money(line.unitPrice), cols.unit, rowTop, 10, regular);
    textRight(money(line.total), cols.total, rowTop, 10, bold);
    y = rowTop - Math.max(1, labelLines.length) * 14 - 8;
    page.drawLine({
      start: { x: MARGIN, y: y + 4 },
      end: { x: MARGIN + CONTENT_WIDTH, y: y + 4 },
      thickness: 0.6,
      color: C.line,
    });
    y -= 10;
  }

  // --- Total payé ------------------------------------------------------------
  y -= 22;
  const boxWidth = 230;
  const boxX = MARGIN + CONTENT_WIDTH - boxWidth;
  page.drawRectangle({
    x: boxX,
    y: y - 34,
    width: boxWidth,
    height: 50,
    color: C.marine,
  });
  text("TOTAL PAYÉ", boxX + 14, y - 4, 8, bold, C.blueLight);
  textRight(money(data.total), boxX + boxWidth - 14, y - 22, 17, bold, C.white);

  // Cachet « payé »
  page.drawRectangle({
    x: MARGIN,
    y: y - 34,
    width: 84,
    height: 50,
    color: C.successTint,
    borderColor: C.success,
    borderWidth: 1.5,
  });
  const stamp = "PAYÉ";
  const stampSize = 20;
  text(
    stamp,
    MARGIN + 42 - widthOf(bold, stamp, stampSize) / 2,
    y - 16,
    stampSize,
    bold,
    C.success,
  );
  y -= 70;

  // --- Détail du paiement ----------------------------------------------------
  text("DÉTAIL DU PAIEMENT", MARGIN, y, 7.5, bold, C.blue);
  y -= 18;
  const detail: [string, string][] = [
    ["Mode de paiement", data.paymentMethod],
    ["Date du paiement", formatDate(data.paidAt)],
  ];
  if (data.paymentRef)
    detail.push(["Référence de la transaction", data.paymentRef]);
  for (const [label, value] of detail) {
    text(label, MARGIN, y, 9, regular, C.faint);
    const shown = truncateToWidth(
      regular,
      toEncodable(regular, value),
      9.5,
      CONTENT_WIDTH - 170,
    );
    text(shown, MARGIN + 170, y, 9.5, bold);
    y -= 16;
  }
  y -= 8;
  paragraph(
    "Ce document atteste du paiement de la commande indiquée ci-dessus. Conservez-le avec votre confirmation de commande.",
    MARGIN,
    y,
    9,
    regular,
    CONTENT_WIDTH,
    C.soft,
    13,
  );

  // --- Pied de page : identité légale ---------------------------------------
  const legalBits = [
    data.company.name,
    data.company.legalForm,
    data.company.registration ? `RCCM : ${data.company.registration}` : null,
    data.company.taxId ? `IFU : ${data.company.taxId}` : null,
  ].filter((bit): bit is string => Boolean(bit));
  page.drawLine({
    start: { x: MARGIN, y: 78 },
    end: { x: MARGIN + CONTENT_WIDTH, y: 78 },
    thickness: 0.8,
    color: C.line,
  });
  let footerY = 62;
  footerY = paragraph(
    legalBits.join(" · "),
    MARGIN,
    footerY,
    8,
    regular,
    CONTENT_WIDTH,
    C.soft,
    11,
  );
  if (data.company.address) {
    footerY = paragraph(
      data.company.address,
      MARGIN,
      footerY,
      8,
      regular,
      CONTENT_WIDTH,
      C.faint,
      11,
    );
  }
  paragraph(
    `Une question ? WhatsApp ${data.company.phone} · ${data.company.website}`,
    MARGIN,
    footerY,
    8,
    regular,
    CONTENT_WIDTH,
    C.faint,
    11,
  );

  return Buffer.from(await doc.save());
}
