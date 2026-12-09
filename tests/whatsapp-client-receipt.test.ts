/**
 * Reçu d'un client WhatsApp : modèle pur, refus, contenu et PDF. Aucune base, aucun envoi.
 * Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PDFDocument } from "pdf-lib";
import {
  formatReceiptNumber,
  isReceiptNumber,
  type ReceiptLegalInput,
} from "../lib/receipts/model";
import { generateReceiptPdf } from "../lib/receipts/pdf";
import { buildClientReceiptData } from "../lib/whatsapp-clients/receipt";
import type { ClientView } from "../lib/whatsapp-clients/rules";

const LEGAL: ReceiptLegalInput = {
  companyName: "",
  legalForm: "",
  address: "",
  contactEmail: "",
  registration: "",
  taxId: "",
};

function client(over: Partial<ClientView> = {}): ClientView {
  return {
    id: "3f9a1c7b-1111-4222-8333-444455556666",
    firstName: "Awa",
    lastName: "Ouédraogo",
    phone: "+226 70123456",
    email: "awa@exemple.com",
    serviceName: "Activation de Windows 11",
    amountPaid: 4000,
    servedOn: new Date("2026-12-10T00:00:00Z"),
    notes: "Note interne : ne doit JAMAIS figurer sur le reçu.",
    createdById: "aaaaaaaa-0000-4000-8000-000000000001",
    createdByLabel: "assistant@exemple.com",
    emailSentAt: null,
    emailSendCount: 0,
    receiptNumber: "REC-2026-000042",
    receiptIssuedAt: null,
    receiptEmailedAt: null,
    receiptEmailCount: 0,
    archivedAt: null,
    archiveReason: null,
    createdAt: new Date("2026-12-10T09:00:00Z"),
    ...over,
  };
}

const build = (over: Partial<ClientView> = {}, legal = LEGAL) =>
  buildClientReceiptData({
    number: "REC-2026-000042",
    client: client(over),
    legal,
    siteName: "Référence Informatique",
    phone: "+226 75 78 97 37",
    website: "www.reference-informatique.com",
  });

describe("modèle du reçu d'un client WhatsApp", () => {
  it("reprend le client, le service et le montant de la fiche", () => {
    const data = build();
    assert.equal(data.number, "REC-2026-000042");
    assert.equal(data.client.name, "Awa Ouédraogo");
    assert.equal(data.client.email, "awa@exemple.com");
    assert.equal(data.client.phone, "+226 70123456");
    assert.equal(data.lines.length, 1);
    assert.equal(data.lines[0].label, "Activation de Windows 11");
    assert.equal(data.lines[0].quantity, 1);
    assert.equal(data.lines[0].unitPrice, 4000);
    assert.equal(data.lines[0].total, 4000);
    assert.equal(data.total, 4000);
  });

  it("date du reçu = jour du paiement saisi sur la fiche", () => {
    assert.equal(build().paidAt.toISOString().slice(0, 10), "2026-12-10");
  });

  it("la référence est celle de la fiche, étiquetée « Service »", () => {
    const data = build();
    assert.equal(data.orderRef, "WA-3F9A1C7B");
    assert.equal(data.refLabel, "Service");
  });

  it("paiement direct, sans référence de transaction inventée", () => {
    const data = build();
    assert.match(data.paymentMethod, /Paiement direct/);
    assert.equal(data.paymentRef, null);
  });

  it("n'emporte jamais la note interne ni l'auteur de la fiche", () => {
    const json = JSON.stringify(build());
    assert.doesNotMatch(json, /JAMAIS figurer/);
    assert.doesNotMatch(json, /assistant@exemple/);
  });

  it("refuse sans montant, avec un montant nul, ou sur une fiche archivée", () => {
    assert.throws(() => build({ amountPaid: null }), /pas de reçu/);
    assert.throws(() => build({ amountPaid: 0 }), /pas de reçu/);
    assert.throws(() => build({ archivedAt: new Date() }), /pas de reçu/);
  });

  it("mentions légales : seulement celles qui sont saisies", () => {
    assert.equal(build().company.registration, null);
    assert.equal(build().company.taxId, null);
    const full = build(
      {},
      { ...LEGAL, registration: "BF OUA 2026 B 0001", taxId: "00123456A" },
    );
    assert.equal(full.company.registration, "BF OUA 2026 B 0001");
    assert.equal(full.company.taxId, "00123456A");
    assert.equal(build().company.name, "Référence Informatique");
  });

  it("le numéro suit le format commun aux reçus de commande", () => {
    assert.ok(isReceiptNumber(build().number));
    assert.equal(formatReceiptNumber(2026, 42), "REC-2026-000042");
  });
});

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

describe("PDF du reçu d'un client WhatsApp", () => {
  it("produit un PDF valide d'une page A4 portrait", async () => {
    const pdf = await generateReceiptPdf(build());
    assert.equal(pdf.subarray(0, 4).toString("latin1"), "%PDF");
    const { pages, width, height, doc } = await inspect(pdf);
    assert.equal(pages, 1);
    assert.ok(height > width, "portrait");
    assert.ok(
      Math.abs(width - 595.28) < 0.5 && Math.abs(height - 841.89) < 0.5,
    );
    assert.match(doc.getTitle() ?? "", /REC-2026-000042/);
  });

  it("parle de « service » et non de « commande » dans ses métadonnées", async () => {
    const { doc } = await inspect(await generateReceiptPdf(build()));
    assert.match(doc.getSubject() ?? "", /service WA-3F9A1C7B/);
    assert.doesNotMatch(doc.getSubject() ?? "", /commande/);
  });

  it("sort sans erreur pour un nom très long, des accents et des caractères hors police", async () => {
    const data = build({
      firstName: "Aminata Fatoumata Rasmata",
      lastName: "Ouédraogo-Sawadogo محمد Ɛbɛ 🎓",
      serviceName:
        "Un service avec un intitulé extrêmement long pour vérifier la troncature : activation, installation, dépannage, maintenance, formation et accompagnement à distance",
    });
    assert.equal((await inspect(await generateReceiptPdf(data))).pages, 1);
  });

  it("un reçu de commande garde « Commande » (aucune régression)", async () => {
    const data = { ...build(), refLabel: undefined, orderRef: "3F9A1C7B" };
    const { doc } = await inspect(await generateReceiptPdf(data));
    assert.match(doc.getSubject() ?? "", /commande 3F9A1C7B/);
  });
});
