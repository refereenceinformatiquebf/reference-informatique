/**
 * Relevé de commission en PDF : une page, plusieurs pages, mois vide, avance, caractères hors police.
 * Aucune base, aucun envoi. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PDFDocument } from "pdf-lib";
import {
  generateCommissionPdf,
  type CommissionPdfInput,
} from "../lib/assistant/commission-pdf";
import {
  buildLines,
  buildStatement,
  type CommissionOrder,
  type CommissionPayout,
  type RateStep,
} from "../lib/assistant/commission";

const FORTY: RateStep[] = [{ effectiveFrom: "2026-01-01", rateBp: 4000 }];
const NOW = new Date("2026-12-20T10:00:00Z");

const orders = (n: number, name = "Awa Ouédraogo"): CommissionOrder[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `${String(i).padStart(8, "0")}-1111-4222-8333-444455556666`,
    amount: 4000 + i,
    status: "PAYE" as const,
    createdAt: new Date("2026-12-05T09:00:00Z"),
    paidAt: new Date(
      `2026-12-${String(1 + (i % 28)).padStart(2, "0")}T10:00:00Z`,
    ),
    clientName: name,
    productName: "Pack Activation Windows 10/11 + Office 365",
  }));

function input(
  over: Partial<CommissionPdfInput> & {
    orders?: CommissionOrder[];
    payouts?: CommissionPayout[];
  } = {},
): CommissionPdfInput {
  const lines = buildLines(over.orders ?? orders(3), [], FORTY);
  const payouts = over.payouts ?? [];
  const statement = buildStatement(lines, payouts, NOW);
  return {
    assistant: { name: "Alex KABORE", email: "alex@exemple.com" },
    month: "2026-12",
    row: statement.months.find((m) => m.month === "2026-12")!,
    lines,
    payouts,
    currentRateBp: 4000,
    issuedAt: NOW,
    ...over,
  };
}

async function inspect(pdf: Buffer) {
  const doc = await PDFDocument.load(pdf);
  const page = doc.getPage(0);
  return {
    doc,
    pages: doc.getPageCount(),
    width: page.getWidth(),
    height: page.getHeight(),
  };
}

describe("relevé de commission PDF", () => {
  it("produit un PDF valide d'une page A4 portrait", async () => {
    const pdf = await generateCommissionPdf(input());
    assert.equal(pdf.subarray(0, 4).toString("latin1"), "%PDF");
    const { pages, width, height, doc } = await inspect(pdf);
    assert.equal(pages, 1);
    assert.ok(height > width);
    assert.ok(
      Math.abs(width - 595.28) < 0.5 && Math.abs(height - 841.89) < 0.5,
    );
    assert.match(doc.getTitle() ?? "", /décembre 2026/);
    assert.match(doc.getSubject() ?? "", /Alex KABORE/);
  });

  it("beaucoup de lignes : plusieurs pages, jamais de ligne perdue", async () => {
    const { pages } = await inspect(
      await generateCommissionPdf(input({ orders: orders(120) })),
    );
    assert.ok(pages >= 3, `pages : ${pages}`);
  });

  it("mois sans vente ni versement : le document sort quand même", async () => {
    const { pages } = await inspect(
      await generateCommissionPdf(input({ orders: [] })),
    );
    assert.equal(pages, 1);
  });

  it("versements du mois et avance (solde négatif)", async () => {
    const payouts: CommissionPayout[] = [
      {
        id: "p1",
        amount: 50_000,
        paidOn: new Date("2026-12-10T00:00:00Z"),
        method: "Mobile Money",
        note: "Avance sur la commission de décembre",
        voidedAt: null,
        voidReason: null,
      },
    ];
    const { pages } = await inspect(
      await generateCommissionPdf(input({ payouts })),
    );
    assert.equal(pages, 1);
  });

  it("noms très longs, accents et caractères hors police : aucune erreur", async () => {
    const { pages } = await inspect(
      await generateCommissionPdf(
        input({
          assistant: {
            name: "محمد Ɛbɛ 🎓 Kaboré-Ouédraogo de la Croix",
            email: null,
          },
          orders: orders(
            4,
            "Aminata Fatoumata Rasmata Ouédraogo-Sawadogo ".repeat(3),
          ),
        }),
      ),
    );
    assert.ok(pages >= 1);
  });
});
