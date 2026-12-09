/**
 * Reçus de paiement : numéro, droit au reçu, contenu, droits d'accès et PDF. Aucune
 * base, aucun envoi. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { PDFDocument } from "pdf-lib";
import {
  buildReceiptData,
  canViewReceipt,
  formatReceiptNumber,
  isReceiptNumber,
  paymentMethodLabel,
  receiptEligibility,
  visiblePaymentRef,
  type ReceiptLegalInput,
  type ReceiptOrderInput,
} from "../lib/receipts/model";
import { generateReceiptPdf } from "../lib/receipts/pdf";

const EMPTY_LEGAL: ReceiptLegalInput = {
  companyName: "",
  legalForm: "",
  address: "",
  contactEmail: "",
  registration: "",
  taxId: "",
};

const order = (
  overrides: Partial<ReceiptOrderInput> = {},
): ReceiptOrderInput => ({
  id: "3f9a1c7b-1111-4222-8333-444455556666",
  status: "PAYE",
  amount: 8000,
  quantity: 2,
  unitPrice: 4000,
  paidAt: new Date("2026-11-20T10:30:00Z"),
  paymentProvider: "SASPAY",
  product: { name: "Pack Activation Windows 10/11 + Office 365 à vie" },
  service: null,
  profile: {
    name: "Awa Ouédraogo",
    email: "awa@exemple.com",
    phone: "+22670123456",
  },
  payments: [{ provider: "SASPAY", providerRef: "txn-9f8e7d6c-0000" }],
  ...overrides,
});

const build = (o: ReceiptOrderInput, legal = EMPTY_LEGAL) =>
  buildReceiptData({
    number: "REC-2026-000042",
    order: o,
    legal,
    siteName: "Référence Informatique",
    phone: "+226 75 78 97 37",
    website: "www.reference-informatique.com",
  });

describe("numéro de reçu", () => {
  it("se formate sur six chiffres, avec l'année", () => {
    assert.equal(formatReceiptNumber(2026, 1), "REC-2026-000001");
    assert.equal(formatReceiptNumber(2026, 123456), "REC-2026-123456");
    assert.equal(formatReceiptNumber(2027, 42), "REC-2027-000042");
  });

  it("se reconnaît, et rien d'autre", () => {
    assert.equal(isReceiptNumber("REC-2026-000042"), true);
    for (const bad of [
      "REC-26-000042",
      "REC-2026-42",
      "rec-2026-000042",
      "RI-2026-000042",
      "",
    ]) {
      assert.equal(isReceiptNumber(bad), false, bad);
    }
  });
});

describe("droit à un reçu", () => {
  it("seule une commande payée donne un reçu", () => {
    assert.deepEqual(receiptEligibility("PAYE"), { ok: true });
    assert.deepEqual(receiptEligibility("EN_ATTENTE"), {
      ok: false,
      reason: "not_paid",
    });
    assert.deepEqual(receiptEligibility("ECHOUE"), {
      ok: false,
      reason: "not_paid",
    });
    assert.deepEqual(receiptEligibility("ANNULE"), {
      ok: false,
      reason: "not_paid",
    });
    assert.deepEqual(receiptEligibility("REMBOURSE"), {
      ok: false,
      reason: "refunded",
    });
  });

  it("le modèle refuse de construire un reçu pour une commande non payée", () => {
    for (const status of [
      "EN_ATTENTE",
      "ECHOUE",
      "ANNULE",
      "REMBOURSE",
    ] as const) {
      assert.throws(() => build(order({ status })), /pas payée/);
    }
    assert.throws(() => build(order({ paidAt: null })), /pas payée/);
  });
});

describe("contenu du reçu", () => {
  it("reprend le client, la ligne, le total et la date de paiement", () => {
    const data = build(order());
    assert.equal(data.number, "REC-2026-000042");
    assert.equal(data.orderRef, "3F9A1C7B");
    assert.equal(data.client.name, "Awa Ouédraogo");
    assert.equal(data.total, 8000);
    assert.deepEqual(data.lines, [
      {
        label: "Pack Activation Windows 10/11 + Office 365 à vie",
        quantity: 2,
        unitPrice: 4000,
        total: 8000,
      },
    ]);
    assert.equal(data.paidAt.toISOString(), "2026-11-20T10:30:00.000Z");
  });

  it("recalcule le prix unitaire d'une ancienne commande qui n'en porte pas", () => {
    const data = build(order({ unitPrice: null, quantity: 4, amount: 10000 }));
    assert.equal(data.lines[0].unitPrice, 2500);
  });

  it("désigne un service par son nom, sinon « Commande »", () => {
    assert.equal(
      build(
        order({ product: null, service: { name: "Conception de site web" } }),
      ).lines[0].label,
      "Conception de site web",
    );
    assert.equal(
      build(order({ product: null, service: null })).lines[0].label,
      "Commande",
    );
  });

  it("dit comment le client a payé", () => {
    assert.match(paymentMethodLabel("SASPAY"), /en ligne/);
    assert.match(paymentMethodLabel("WHATSAPP_MANUAL"), /direct/);
  });

  it("montre la référence de transaction en ligne, jamais la référence interne manuelle", () => {
    assert.equal(
      visiblePaymentRef([{ provider: "SASPAY", providerRef: "txn-9f8e" }]),
      "txn-9f8e",
    );
    assert.equal(
      visiblePaymentRef([
        { provider: "WHATSAPP_MANUAL", providerRef: "manual:abc" },
      ]),
      null,
    );
    assert.equal(
      visiblePaymentRef([{ provider: "SASPAY", providerRef: "manual:abc" }]),
      null,
    );
    assert.equal(visiblePaymentRef([]), null);
  });

  it("n'invente aucune mention légale : RCCM et IFU seulement s'ils sont saisis", () => {
    const bare = build(order());
    assert.equal(bare.company.name, "Référence Informatique");
    assert.equal(bare.company.registration, null);
    assert.equal(bare.company.taxId, null);
    assert.equal(bare.company.address, null);

    const full = build(order(), {
      companyName: "Référence Informatique SARL",
      legalForm: "SARL",
      address: "Ouagadougou, Burkina Faso",
      contactEmail: "contact@exemple.bf",
      registration: "BF OUA 2026 B 0001",
      taxId: "00123456A",
    });
    assert.equal(full.company.name, "Référence Informatique SARL");
    assert.equal(full.company.registration, "BF OUA 2026 B 0001");
    assert.equal(full.company.taxId, "00123456A");
  });
});

describe("qui peut lire un reçu", () => {
  const target = { profileId: "client-a" };
  it("l'administrateur lit tout", () => {
    assert.equal(
      canViewReceipt({ role: "ADMIN", profileId: "admin-1" }, target),
      true,
    );
  });
  it("le client lit le sien, pas celui d'un autre", () => {
    assert.equal(
      canViewReceipt({ role: "CLIENT", profileId: "client-a" }, target),
      true,
    );
    assert.equal(
      canViewReceipt({ role: "CLIENT", profileId: "client-b" }, target),
      false,
    );
  });
  it("un assistant n'a aucun droit particulier : seulement ses propres achats", () => {
    assert.equal(
      canViewReceipt({ role: "ASSISTANT", profileId: "assistant-1" }, target),
      false,
    );
    assert.equal(
      canViewReceipt({ role: "ASSISTANT", profileId: "client-a" }, target),
      true,
    );
  });
});

async function inspect(buffer: Buffer) {
  assert.equal(buffer.subarray(0, 5).toString("latin1"), "%PDF-");
  const doc = await PDFDocument.load(buffer);
  const [page] = doc.getPages();
  return {
    pages: doc.getPageCount(),
    width: page.getWidth(),
    height: page.getHeight(),
    doc,
  };
}

describe("PDF du reçu", () => {
  it("produit un PDF valide d'une page A4 portrait", async () => {
    const { pages, width, height, doc } = await inspect(
      await generateReceiptPdf(build(order())),
    );
    assert.equal(pages, 1);
    assert.ok(height > width, "portrait");
    assert.ok(
      Math.abs(width - 595.28) < 0.5 && Math.abs(height - 841.89) < 0.5,
    );
    assert.match(doc.getTitle() ?? "", /REC-2026-000042/);
  });

  it("sort sans erreur pour un nom de produit très long et des caractères hors WinAnsi", async () => {
    const data = build(
      order({
        product: {
          name: "Pack de Formations Complètes : Excel, Word, PowerPoint, Access et Intelligence Artificielle — niveau débutant à avancé, avec exercices corrigés et certificat",
        },
        profile: { name: "محمد Ɛbɛ 🎓 Traoré", email: null, phone: null },
      }),
    );
    assert.equal((await inspect(await generateReceiptPdf(data))).pages, 1);
  });

  it("sort avec toutes les mentions légales, et sans aucune", async () => {
    const full = build(
      order({ paymentProvider: "WHATSAPP_MANUAL", payments: [] }),
      {
        companyName: "Référence Informatique SARL",
        legalForm:
          "Société à responsabilité limitée au capital de 1 000 000 F CFA",
        address: "Secteur 15, Ouagadougou, Burkina Faso",
        contactEmail: "contact@exemple.bf",
        registration: "BF OUA 2026 B 0001",
        taxId: "00123456A",
      },
    );
    assert.equal((await inspect(await generateReceiptPdf(full))).pages, 1);
    assert.equal(
      (await inspect(await generateReceiptPdf(build(order())))).pages,
      1,
    );
  });

  it("reste léger", async () => {
    const buffer = await generateReceiptPdf(build(order()));
    assert.ok(buffer.length < 120_000, `${buffer.length} octets`);
  });
});

describe("routes et actions des reçus", () => {
  const read = (file: string) =>
    readFileSync(path.join(__dirname, "..", file), "utf8");

  it("l'action d'envoi vérifie l'administrateur avant tout", () => {
    const part = read("lib/actions/admin/receipts.ts").split(
      /^export async function /m,
    )[1]!;
    const body = part
      .slice(part.indexOf("{"))
      .split("\n")
      .slice(1)
      .find((line) => line.trim() !== "");
    assert.match(body ?? "", /await requireAdmin\(\)/);
  });

  it("la route par commande exige une session et ne confirme pas l'existence", () => {
    const source = read("app/api/recu/[id]/route.ts");
    assert.match(source, /getCurrentProfile\(\)/);
    assert.match(source, /status: 401/);
    assert.match(source, /canViewReceipt/);
    assert.match(source, /if \(!allowed\) return notFound\(\)/);
  });

  it("la route par lien personnel passe par le jeton et respecte son expiration", () => {
    const source = read("app/api/recu/suivi/[token]/route.ts");
    assert.match(source, /findOrderByToken\(token\)/);
    assert.match(source, /accessLinkExpired/);
    assert.match(source, /status: 410/);
  });

  it("la réponse n'est jamais mise en cache partagé", () => {
    assert.match(read("lib/receipts/response.ts"), /private, no-store/);
  });
});
