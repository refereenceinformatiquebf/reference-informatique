/**
 * Bout en bout du stock « Licences et codes » contre la VRAIE base, dans une transaction ANNULÉE :
 * aucune valeur, aucune fiche conservée. Vérifie l'import, le tirage (jamais deux fois la même valeur),
 * le cloisonnement entre assistants et les droits du propriétaire.
 *
 *   node --env-file=.env --conditions=react-server --import tsx scripts/e2e/stock.e2e.mts
 */
import assert from "node:assert/strict";
import { prisma } from "../../lib/prisma/client";
import { applyWhatsappMigration } from "./whatsapp-migration";
import {
  drawItem,
  getStockCounts,
  importStock,
  itemsForClient,
  listItems,
  restockItem,
  withdrawItem,
  type StockActor,
} from "../../lib/stock/server";
import { parseImportText } from "../../lib/stock/rules";
import { registerClient } from "../../lib/whatsapp-clients/server";
import { clientSchema } from "../../lib/whatsapp-clients/rules";

class Rollback extends Error {}

let passed = 0;
function ok(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`OK   ${name}`);
}

const profiles = await prisma.profile.findMany({
  where: { role: "CLIENT", email: { not: null } },
  take: 3,
  orderBy: { createdAt: "asc" },
  select: { id: true, email: true, name: true },
});
if (profiles.length < 3) throw new Error("Il faut trois profils clients pour le test.");
const [pa, pb, pc] = profiles;
const A: StockActor = { ...pa, role: "ASSISTANT" };
const B: StockActor = { ...pb, role: "ASSISTANT" };
const ADMIN: StockActor = { ...pc, role: "ADMIN" };

// Valeurs de test : préfixe improbable, jamais des licences réelles.
const codes = Array.from({ length: 12 }, (_, i) => String(9000 + i));
const online = Array.from({ length: 3 }, (_, i) => `EXPERT-DU-NUMERIQUE-ZZ${i}AA-ZZ${i}BB`);
const offline = Array.from({ length: 3 }, (_, i) => `EXPERT-ZZ${i}AA-ZZ${i}BB-ZZ${i}CC`);

try {
  await prisma.$transaction(
    async (tx) => {
      await applyWhatsappMigration(tx);
      // Le stock réel (lots importés) est mis de côté DANS la transaction annulée : les décomptes et l'ordre
      // de tirage testés ne dépendent ainsi d'aucune donnée de production, qui reste intacte.
      await tx.$executeRawUnsafe(`UPDATE assistant_stock_items SET status = 'RETIRE'`);
      const aside = (await getStockCounts(tx)).CODE_4.total;

      // 1. Import
      const report = parseImportText([...codes, ...online, ...offline, "9000", "bonjour"].join("\n"));
      ok("import : 18 valeurs reconnues, 1 doublon, 1 invalide", () => {
        assert.equal(report.items.length, 18);
        assert.equal(report.duplicates.length, 1);
        assert.equal(report.invalid.length, 1);
      });
      const first = await importStock(report.items, "Lot de test", tx);
      ok("import : 18 ajoutées", () => assert.deepEqual(first, { added: 18, ignored: 0 }));
      const again = await importStock(report.items, "Lot de test", tx);
      ok("réimport du même lot : tout ignoré, rien d'écrasé", () => assert.deepEqual(again, { added: 0, ignored: 18 }));

      const counts = await getStockCounts(tx);
      ok("décompte par type", () => {
        assert.equal(counts.CODE_4.available, 12);
        assert.equal(counts.LICENCE_EN_LIGNE.available, 3);
        assert.equal(counts.LICENCE_HORS_LIGNE.available, 3);
        assert.equal(counts.CODE_4.low, false);
        assert.equal(counts.LICENCE_EN_LIGNE.low, true);
      });

      // 2. Tirage
      const d1 = await drawItem(A, { kind: "CODE_4", clientName: "Awa Ouédraogo", clientPhone: "+226 70123456" }, tx);
      const d2 = await drawItem(A, { kind: "CODE_4", clientName: "Mamadou Traoré", clientPhone: null }, tx);
      ok("tirage : deux clients, deux valeurs différentes, premier arrivé premier servi", () => {
        assert.equal(d1.ok && d2.ok, true);
        assert.notEqual(d1.ok && d1.item.value, d2.ok && d2.item.value);
        assert.equal(d1.ok && d1.item.value, "9000");
        assert.equal(d2.ok && d2.item.value, "9001");
        assert.equal(d1.ok && d1.item.status, "ENVOYE");
        assert.equal(d1.ok && d1.item.sentById, A.id);
        assert.equal(d1.ok && d1.item.clientName, "Awa Ouédraogo");
      });
      const many = await Promise.all(Array.from({ length: 5 }, (_, i) => drawItem(A, { kind: "CODE_4", clientName: `Client ${i}`, clientPhone: null }, tx)));
      const values = many.flatMap((r) => (r.ok ? [r.item.value] : []));
      ok("5 tirages simultanés : 5 valeurs toutes différentes", () => {
        assert.equal(values.length, 5);
        assert.equal(new Set(values).size, 5);
      });
      const tooShort = await drawItem(A, { kind: "CODE_4", clientName: "A", clientPhone: null }, tx);
      assert.equal(!tooShort.ok && tooShort.code, "invalid");
      passed += 1;
      console.log("OK   nom d'un seul caractère : refusé, aucune valeur consommée");
      assert.equal((await getStockCounts(tx)).CODE_4.available, 12 - 7);
      passed += 1;
      console.log("OK   le stock a baissé d'exactement 7 (aucun tirage perdu)");

      // Le client est FACULTATIF : l'assistant prend la valeur et la donne lui-même.
      for (const clientName of [null, "  ", ""]) {
        const noClient = await drawItem(A, { kind: "CODE_4", clientName, clientPhone: null }, tx);
        ok(`sans client (${JSON.stringify(clientName)}) : accepté, attribué à l'assistant, sans nom ni téléphone`, () => {
          assert.equal(noClient.ok, true);
          assert.equal(noClient.ok && noClient.item.status, "ENVOYE");
          assert.equal(noClient.ok && noClient.item.sentById, A.id);
          assert.equal(noClient.ok && noClient.item.clientName, null);
          assert.equal(noClient.ok && noClient.item.clientPhone, null);
        });
        if (noClient.ok) await restockItem(ADMIN, noClient.item.id, "test : remise en stock", tx);
      }
      assert.equal((await getStockCounts(tx)).CODE_4.available, 12 - 7);
      passed += 1;
      console.log("OK   après remise en stock des essais sans client : toujours 7 de pris");

      // 3. Stock épuisé
      for (let i = 0; i < 3; i += 1) await drawItem(A, { kind: "LICENCE_EN_LIGNE", clientName: "Client", clientPhone: null }, tx);
      const empty = await drawItem(A, { kind: "LICENCE_EN_LIGNE", clientName: "Client de trop", clientPhone: null }, tx);
      ok("stock épuisé : refus clair, rien d'attribué", () => {
        assert.equal(!empty.ok && empty.code, "empty");
        assert.match(!empty.ok ? empty.message : "", /prévenez le propriétaire/);
      });

      // 4. Lien avec une fiche WhatsApp + cloisonnement
      const fiche = await registerClient(
        { ...A, role: "ASSISTANT" },
        clientSchema().parse({ firstName: "Fatou", lastName: "Diallo", phone: "+226 70999111", email: "", serviceName: "Activation de Windows 11", amountPaid: "4000", servedOn: new Date().toISOString().slice(0, 10), notes: "" }),
        {},
        tx,
      );
      if (!fiche.ok) throw new Error("fiche refusée");
      const linked = await drawItem(A, { kind: "LICENCE_HORS_LIGNE", clientName: "Fatou Diallo", clientPhone: "+226 70999111", whatsappClientId: fiche.client.id }, tx);
      ok("tirage lié à la fiche de l'assistant", () => assert.equal(linked.ok && linked.item.whatsappClientId, fiche.client.id));
      const event = await tx.whatsappClientEvent.findFirst({ where: { clientId: fiche.client.id, type: "LICENCE_ENVOYEE" } });
      ok("historique de la fiche : valeur masquée, jamais en clair", () => {
        assert.ok(event);
        assert.ok(!event?.detail?.includes("ZZ0AA") && !event?.detail?.includes("ZZ1AA") && !event?.detail?.includes("ZZ2AA"));
        assert.match(event?.detail ?? "", /^Licence hors ligne ••••-/);
      });
      const cross = await drawItem(B, { kind: "LICENCE_HORS_LIGNE", clientName: "Pirate", clientPhone: null, whatsappClientId: fiche.client.id }, tx);
      ok("assistant B : lier un envoi à la fiche de A refusé (introuvable)", () => assert.equal(!cross.ok && cross.code, "not_found"));
      assert.equal((await listItems(B, {}, tx)).length, 0);
      passed += 1;
      console.log("OK   assistant B : ne voit aucun envoi de A");
      assert.equal((await itemsForClient(B, fiche.client.id, tx)).length, 0);
      assert.equal((await itemsForClient(A, fiche.client.id, tx)).length, 1);
      passed += 1;
      console.log("OK   envois d'une fiche : visibles de A, invisibles de B");
      const mine = await listItems(A, {}, tx);
      ok("assistant A : voit ses envois, uniquement envoyés", () => {
        assert.equal(mine.length, 7 + 3 + 1);
        assert.ok(mine.every((item) => item.status === "ENVOYE" && item.sentById === A.id));
      });

      // 5. Propriétaire
      const all = await listItems(ADMIN, { status: "ENVOYE" }, tx);
      ok("administrateur : voit tous les envois", () => assert.equal(all.length, 11));
      const byAssistant = await listItems(ADMIN, { assistantId: A.id }, tx);
      ok("administrateur : filtre par assistant", () => assert.equal(byAssistant.length, 11));
      const search = await listItems(ADMIN, { q: "Fatou" }, tx);
      ok("administrateur : recherche par client", () => assert.equal(search.length, 1));
      const denied = await restockItem(A, d1.ok ? d1.item.id : "", "essai", tx);
      ok("assistant : remise en stock refusée", () => assert.equal(!denied.ok && denied.code, "refused"));
      const noReason = await restockItem(ADMIN, d1.ok ? d1.item.id : "", "x", tx);
      ok("administrateur : motif obligatoire", () => assert.equal(!noReason.ok && noReason.code, "invalid"));
      const back = await restockItem(ADMIN, d1.ok ? d1.item.id : "", "Client injoignable, code non transmis", tx);
      ok("remise en stock : redevient disponible, client effacé, trace gardée", () => {
        assert.equal(back.ok && back.item.status, "DISPONIBLE");
        assert.equal(back.ok && back.item.clientName, null);
        assert.equal(back.ok && back.item.sentById, null);
        assert.match(back.ok ? back.item.note ?? "" : "", /envoyée à Awa Ouédraogo/);
      });
      const redraw = await drawItem(B, { kind: "CODE_4", clientName: "Nouveau client", clientPhone: null }, tx);
      ok("valeur remise en stock : reprise en premier par le suivant", () => assert.equal(redraw.ok && redraw.item.value, "9000"));
      const withdrawn = await withdrawItem(ADMIN, d2.ok ? d2.item.id : "", "Code refusé par le site", tx);
      ok("retrait d'une valeur défectueuse", () => {
        assert.equal(withdrawn.ok && withdrawn.item.status, "RETIRE");
        assert.match(withdrawn.ok ? withdrawn.item.withdrawReason ?? "" : "", /Code refusé/);
      });
      const noWithdraw = await withdrawItem(B, d2.ok ? d2.item.id : "", "essai de retrait", tx);
      ok("assistant : retrait refusé", () => assert.equal(!noWithdraw.ok && noWithdraw.code, "refused"));
      const final = await getStockCounts(tx);
      ok("décompte final cohérent (total = 18, rien perdu)", () => {
        assert.equal(final.CODE_4.total, 12 + aside);
        assert.equal(final.CODE_4.withdrawn, 1 + aside);
        assert.equal(final.CODE_4.available + final.CODE_4.sent + final.CODE_4.withdrawn, 12 + aside);
      });

      throw new Rollback();
    },
    { timeout: 180_000, maxWait: 30_000 },
  );
} catch (error) {
  if (!(error instanceof Rollback)) {
    console.error(error);
    process.exitCode = 1;
  }
}

console.log(`\n${passed} contrôles réussis`);
await prisma.$disconnect();
