/**
 * Bout en bout des reçus contre la VRAIE base, dans une transaction annulée à la fin :
 * aucun numéro n'est conservé, aucun e-mail n'est envoyé.
 *
 *   node --env-file=.env --conditions=react-server --import tsx scripts/e2e/recus.e2e.mts
 */
import assert from "node:assert/strict";
import { prisma } from "../../lib/prisma/client";
import { isReceiptNumber } from "../../lib/receipts/model";
import { generateReceiptPdf } from "../../lib/receipts/pdf";
import { receiptResponse } from "../../lib/receipts/response";
import { ensureReceiptNumber, loadReceipt } from "../../lib/receipts/server";

class Rollback extends Error {}

let passed = 0;
function ok(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`OK   ${name}`);
}

const legal = {
  companyName: "Référence Informatique",
  legalForm: "",
  address: "Activité exercée principalement en ligne, Burkina Faso",
  contactEmail: "referenceinformatique.bf@gmail.com",
  registration: "",
  taxId: "",
};

const countNumbers = () =>
  prisma.order.count({ where: { receiptNumber: { not: null } } });
const before = await countNumbers();

const paid = await prisma.order.findFirst({
  where: { status: "PAYE", paidAt: { not: null }, receiptNumber: null },
  orderBy: { paidAt: "desc" },
  select: { id: true, amount: true, paymentProvider: true },
});
const pending = await prisma.order.findFirst({
  where: { status: "EN_ATTENTE" },
  select: { id: true },
});
const refunded = await prisma.order.findFirst({
  where: { status: "REMBOURSE" },
  select: { id: true },
});
if (!paid) throw new Error("Aucune commande payée sans reçu pour le test.");

try {
  await prisma.$transaction(async (tx) => {
    // 1. Numéro attribué à la première émission
    const first = await ensureReceiptNumber(paid.id, tx);
    ok("numéro : bien formé (REC-AAAA-NNNNNN)", () => {
      assert.ok(first);
      assert.ok(isReceiptNumber(first), first);
    });

    // 2. Stable : le deuxième appel renvoie le même numéro, sans en consommer un autre
    const second = await ensureReceiptNumber(paid.id, tx);
    ok("numéro : stable au deuxième appel", () => assert.equal(second, first));

    // 3. Chargement du reçu : mêmes données, même numéro
    const loaded = await loadReceipt(paid.id, { db: tx, legal });
    ok("reçu : chargé avec le même numéro", () => {
      assert.equal(loaded.ok, true);
      if (loaded.ok) {
        assert.equal(loaded.data.number, first);
        assert.equal(loaded.data.total, paid.amount);
        assert.equal(loaded.data.company.name, "Référence Informatique");
        assert.equal(loaded.data.lines.length, 1);
      }
    });

    // 4. PDF valide depuis la base
    if (loaded.ok) {
      const pdf = await generateReceiptPdf(loaded.data);
      ok("PDF généré depuis la base", () => {
        assert.equal(pdf.subarray(0, 5).toString("latin1"), "%PDF-");
        assert.ok(pdf.length > 4000);
      });
    }

    // 4 bis. Réponse HTTP : PDF, téléchargement, jamais de cache partagé
    {
      const inline = await receiptResponse(loaded, new Request("http://x/recu"));
      const download = await receiptResponse(
        loaded,
        new Request("http://x/recu?download=1"),
      );
      const bytes = Buffer.from(await download.arrayBuffer());
      ok("réponse : 200, application/pdf, jamais en cache partagé", () => {
        assert.equal(inline.status, 200);
        assert.equal(inline.headers.get("content-type"), "application/pdf");
        assert.equal(inline.headers.get("cache-control"), "private, no-store");
        assert.equal(bytes.subarray(0, 5).toString("latin1"), "%PDF-");
      });
      ok("réponse : en ligne par défaut, téléchargement avec ?download=1", () => {
        assert.match(inline.headers.get("content-disposition") ?? "", /^inline; filename="Recu-REC-\d{4}-\d{6}\.pdf"$/);
        assert.match(download.headers.get("content-disposition") ?? "", /^attachment; /);
      });
      const refusal = await receiptResponse(
        { ok: false, reason: "not_paid" },
        new Request("http://x/recu"),
      );
      const refunded409 = await receiptResponse(
        { ok: false, reason: "refunded" },
        new Request("http://x/recu"),
      );
      const missing = await receiptResponse(
        { ok: false, reason: "not_found" },
        new Request("http://x/recu"),
      );
      ok("réponse : 409 non payée, 409 remboursée, 404 introuvable", () => {
        assert.equal(refusal.status, 409);
        assert.equal(refunded409.status, 409);
        assert.equal(missing.status, 404);
      });
    }

    // 5. Refus : en attente, remboursée, inconnue, mal formée
    if (pending) {
      const result = await loadReceipt(pending.id, { db: tx, legal });
      ok("refus : commande en attente → not_paid", () =>
        assert.deepEqual(result, { ok: false, reason: "not_paid" }),
      );
      const numberForPending = await ensureReceiptNumber(pending.id, tx);
      ok("refus : aucun numéro attribué à une commande non payée", () =>
        assert.equal(numberForPending, null),
      );
    }
    if (refunded) {
      const result = await loadReceipt(refunded.id, { db: tx, legal });
      ok("refus : commande remboursée → refunded", () =>
        assert.deepEqual(result, { ok: false, reason: "refunded" }),
      );
    }
    const unknown = await loadReceipt("00000000-0000-4000-8000-000000000000", {
      db: tx,
      legal,
    });
    ok("refus : commande inconnue → not_found", () =>
      assert.deepEqual(unknown, { ok: false, reason: "not_found" }),
    );
    const garbage = await loadReceipt("pas-un-uuid", { db: tx, legal });
    ok("refus : identifiant mal formé → not_found", () =>
      assert.deepEqual(garbage, { ok: false, reason: "not_found" }),
    );

    // 6. Numéros distincts pour deux commandes distinctes
    const other = await prisma.order.findFirst({
      where: { status: "PAYE", paidAt: { not: null }, receiptNumber: null, id: { not: paid.id } },
      select: { id: true },
    });
    if (other) {
      const otherNumber = await ensureReceiptNumber(other.id, tx);
      ok("numéros : deux commandes, deux numéros croissants", () => {
        assert.ok(otherNumber);
        assert.notEqual(otherNumber, first);
        assert.ok(otherNumber > first!, `${otherNumber} > ${first}`);
      });
    }

    throw new Rollback();
  });
} catch (error) {
  if (!(error instanceof Rollback)) throw error;
}

const after = await countNumbers();
ok(`rien conservé en base (${before} → ${after})`, () =>
  assert.equal(after, before),
);
console.log(`\n${passed} contrôles réussis.`);
process.exit(0);
