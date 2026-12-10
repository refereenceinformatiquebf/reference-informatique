/**
 * Bout en bout des attestations contre la VRAIE base, dans une transaction annulée
 * à la fin : rien n'est conservé, aucun e-mail n'est envoyé.
 *
 *   node --env-file=.env --conditions=react-server --import tsx scripts/e2e/attestations.e2e.mts
 */
import assert from "node:assert/strict";
import { prisma } from "../../lib/prisma/client";
import { attestationInputSchema } from "../../lib/attestations/model";
import { isAttestationCode } from "../../lib/attestations/code";
import { generateAttestationPdf } from "../../lib/attestations/pdf";
import {
  createAttestation,
  getAttestationById,
  getPublicAttestation,
  listBatchBuyers,
  listClientAttestations,
  markAttestationSent,
  setAttestationStatus,
  toAttestationView,
  updateAttestation,
} from "../../lib/attestations/server";

class Rollback extends Error {}

let passed = 0;
function ok(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`OK   ${name}`);
}

const before = await prisma.attestation.count();
const profile = await prisma.profile.findFirst({
  where: { role: "CLIENT", email: { not: null } },
  select: { id: true, email: true },
});
if (!profile?.email) throw new Error("Aucun client de référence pour le test.");

const input = attestationInputSchema.parse({
  fullName: "Awa Ouédraogo (E2E)",
  email: profile.email.toUpperCase(),
  formation: "Excel de A à Z",
  duration: "20 heures",
  topics: ["Formules", "Graphiques"],
  startDate: "2026-09-01",
  endDate: "2026-09-30",
  issuedOn: "2026-10-02",
});

try {
  await prisma.$transaction(async (tx) => {
    // 1. Création rattachée au profil
    const created = await createAttestation(
      { ...input, profileId: profile.id },
      "E2E",
      tx,
    );
    ok("création : code bien formé", () =>
      assert.ok(isAttestationCode(created.code), created.code),
    );

    // 2. Lecture publique : jamais l'e-mail
    const view = await getPublicAttestation(created.code, tx);
    ok("lecture publique : trouvée, valide", () => {
      assert.ok(view);
      assert.equal(view.status, "VALIDE");
      assert.equal(view.fullName, "Awa Ouédraogo (E2E)");
      assert.deepEqual(view.topics, ["Formules", "Graphiques"]);
      assert.equal(view.startDate, "2026-09-01");
    });
    ok("lecture publique : aucun champ de contact", () => {
      const keys = Object.keys(view!).sort();
      assert.deepEqual(keys, [
        "code",
        "duration",
        "endDate",
        "formation",
        "fullName",
        "issuedOn",
        "startDate",
        "status",
        "topics",
      ]);
    });
    const unknown = await getPublicAttestation("RI-2026-AAAAAA", tx);
    const garbage = await getPublicAttestation("n-importe-quoi", tx);
    ok("lecture publique : code inconnu ou mal formé", () => {
      assert.equal(unknown, null);
      assert.equal(garbage, null);
    });

    // 3. Espace client : par profil, et par e-mail seul (casse différente)
    const second = await createAttestation(
      { ...input, fullName: "Par e-mail seulement (E2E)", profileId: null },
      "E2E",
      tx,
    );
    const mine = await listClientAttestations(profile, tx);
    const codes = mine.map((row) => row.code);
    ok("espace client : par profil", () =>
      assert.ok(codes.includes(created.code)),
    );
    ok("espace client : par e-mail, sans tenir compte de la casse", () =>
      assert.ok(codes.includes(second.code)),
    );
    const stranger = await listClientAttestations(
      { id: "00000000-0000-4000-8000-000000000000", email: "inconnu@exemple.com" },
      tx,
    );
    ok("espace client : un autre client ne voit rien", () =>
      assert.equal(stranger.length, 0),
    );

    // 4. Révocation : masquée côté client, signalée côté public ; rétablissement
    await setAttestationStatus(created.id, "REVOQUE", "test de bout en bout", tx);
    const revoked = await getPublicAttestation(created.code, tx);
    const afterRevoke = await listClientAttestations(profile, tx);
    ok("révocation : statut public révoqué", () =>
      assert.equal(revoked?.status, "REVOQUE"),
    );
    ok("révocation : disparaît de l'espace client", () =>
      assert.ok(!afterRevoke.some((row) => row.code === created.code)),
    );
    await setAttestationStatus(created.id, "VALIDE", null, tx);
    const restored = await getAttestationById(created.id, tx);
    ok("rétablissement : valide, motif effacé", () => {
      assert.equal(restored?.status, "VALIDE");
      assert.equal(restored?.revokeReason, null);
      assert.equal(restored?.revokedAt, null);
    });

    // 5. Marquage d'envoi
    await markAttestationSent(created.id, tx);
    const sent = await getAttestationById(created.id, tx);
    ok("envoi : date enregistrée", () => assert.ok(sent?.sentAt));

    // 6. PDF depuis la ligne de base
    const pdf = await generateAttestationPdf(toAttestationView(restored!));
    ok("PDF généré depuis la base", () => {
      assert.equal(pdf.subarray(0, 5).toString("latin1"), "%PDF-");
      assert.ok(pdf.length > 5000);
    });

    // 7. Dates : pas de décalage de fuseau après l'aller-retour en base
    ok("dates : aller-retour sans décalage", () => {
      assert.equal(restored?.startDate.toISOString().slice(0, 10), "2026-09-01");
      assert.equal(restored?.endDate.toISOString().slice(0, 10), "2026-09-30");
    });

    // 8. Deux codes différents
    ok("deux attestations, deux codes", () =>
      assert.notEqual(created.code, second.code),
    );

    // 9. Correction d'une erreur : même code, nouvelles informations partout
    await updateAttestation(
      created.id,
      {
        ...input,
        profileId: profile.id,
        fullName: "Awa Ouédraogo Corrigée",
        endDate: "2026-10-01",
        duration: null,
        topics: ["Formules"],
      },
      tx,
    );
    const fixed = await getPublicAttestation(created.code, tx);
    const fixedRow = await getAttestationById(created.id, tx);
    ok("correction : le lien déjà remis montre la version corrigée", () => {
      assert.equal(fixed?.fullName, "Awa Ouédraogo Corrigée");
      assert.equal(fixed?.endDate, "2026-10-01");
      assert.equal(fixed?.duration, null);
      assert.deepEqual(fixed?.topics, ["Formules"]);
    });
    ok("correction : code, auteur et validité inchangés", () => {
      assert.equal(fixedRow?.code, created.code);
      assert.equal(fixedRow?.createdBy, "E2E");
      assert.equal(fixedRow?.status, "VALIDE");
      assert.ok(fixedRow?.sentAt);
    });
    const fixedPdf = await generateAttestationPdf(fixed!);
    ok("correction : le PDF se régénère", () =>
      assert.equal(fixedPdf.subarray(0, 5).toString("latin1"), "%PDF-"),
    );

    throw new Rollback();
  });
} catch (error) {
  if (!(error instanceof Rollback)) throw error;
}

// Acheteurs d'une formation (lecture seule)
const product = await prisma.product.findFirst({
  where: { orders: { some: { status: "PAYE" } } },
  select: { id: true, name: true },
});
if (product) {
  const buyers = await listBatchBuyers(product.id);
  ok(`lot : ${buyers.length} acheteur(s) distinct(s) pour « ${product.name} »`, () => {
    assert.ok(buyers.length > 0);
    assert.equal(new Set(buyers.map((b) => b.profileId)).size, buyers.length);
    assert.ok(buyers.every((b) => b.alreadyIssued === false));
  });
}

const after = await prisma.attestation.count();
ok(`rien conservé en base (${before} → ${after})`, () =>
  assert.equal(after, before),
);
console.log(`\n${passed} contrôles réussis.`);
process.exit(0);
