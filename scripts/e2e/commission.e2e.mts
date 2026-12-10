/**
 * Bout en bout de la commission contre la VRAIE base, dans une transaction ANNULÉE : aucune commande,
 * aucune fiche, aucun taux ni versement conservé. Vérifie le calcul à 40 %, le changement de taux,
 * les versements, leur annulation et le cloisonnement entre assistants.
 *
 *   node --env-file=.env --conditions=react-server --import tsx scripts/e2e/commission.e2e.mts
 */
import assert from "node:assert/strict";
import { prisma } from "../../lib/prisma/client";
import { applyWhatsappMigration } from "./whatsapp-migration";
import { createManualOrder } from "../../lib/manual-order";
import { getAllProducts } from "../../lib/catalog/live";
import { registerClient, type StaffActor } from "../../lib/whatsapp-clients/server";
import { clientSchema } from "../../lib/whatsapp-clients/rules";
import { loadCommission, recordPayout, setCommissionRate, voidPayout } from "../../lib/assistant/commission-server";
import { loadAssistantDashboard } from "../../lib/assistant/dashboard-queries";
import { getTeamOverview } from "../../lib/team/queries";

class Rollback extends Error {}

let passed = 0;
function ok(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`OK   ${name}`);
}

const profiles = await prisma.profile.findMany({
  where: { role: "CLIENT", email: { not: null }, createdOrders: { none: {} } },
  take: 4,
  orderBy: { createdAt: "asc" },
  select: { id: true, email: true, name: true },
});
if (profiles.length < 4) throw new Error("Il faut quatre profils clients vierges pour le test.");
const [pa, pb, pc, buyer] = profiles;
const A: StaffActor = { ...pa, role: "ASSISTANT" };
const B: StaffActor = { ...pb, role: "ASSISTANT" };
const ADMIN = { id: pc.id, email: pc.email, name: pc.name };

const products = await getAllProducts();
const inDb = new Set((await prisma.product.findMany({ select: { slug: true } })).map((row) => row.slug));
const product = products.find((item) => item.delivery !== "cle-physique" && inDb.has(item.slug));
if (!product) throw new Error("Aucun produit numérique en base.");

const NOW = new Date();
const days = (d: number) => new Date(NOW.getTime() - d * 86_400_000);
const iso = (d: number) => days(d).toISOString().slice(0, 10);
const today = iso(0);

const fiche = (amount: string, servedOn: string, phone: string) =>
  clientSchema(NOW).parse({ firstName: "Test", lastName: "Client", phone, email: "", serviceName: "Activation de Windows 11", amountPaid: amount, servedOn, notes: "" });

try {
  await prisma.$transaction(
    async (tx) => {
      await applyWhatsappMigration(tx);
      await tx.profile.update({ where: { id: A.id }, data: { role: "ASSISTANT" } });
      await tx.profile.update({ where: { id: B.id }, data: { role: "ASSISTANT" } });

      const make = async (who: StaffActor) => {
        const made = await createManualOrder({
          creator: { id: who.id, email: who.email ?? null, name: who.name ?? null, role: "ASSISTANT" },
          input: { clientEmail: buyer.email!, productSlug: product.slug, quantity: 1, shipping: { city: "", address: "", phone: "" }, reason: "test", markPaid: false },
          db: tx,
          resolveClient: async () => ({ profile: { id: buyer.id }, createdAccount: false }),
        });
        if (!made.ok) throw new Error(made.message);
        return made.orderId;
      };

      // --- avant tout taux : commission nulle (rien d'inventé) --------------------------------
      const a1 = await make(A);
      await tx.order.update({ where: { id: a1 }, data: { status: "PAYE", paidAt: days(3), amount: 10_000 } });
      const none = await loadCommission(A.id, NOW, tx);
      ok("sans taux défini : base comptée, commission nulle", () => {
        assert.equal(none.currentRateBp, 0);
        assert.equal(none.statement.totals.base, 10_000);
        assert.equal(none.statement.totals.commission, 0);
      });

      // --- le propriétaire fixe 40 % depuis le début de l'année -------------------------------
      const set = await setCommissionRate(ADMIN, A.id, 4000, "2026-01-01", tx);
      ok("taux de 40 % fixé", () => assert.equal(set.ok, true));

      const a2 = await make(A);
      await tx.order.update({ where: { id: a2 }, data: { status: "PAYE", paidAt: days(1), amount: 4_000 } });
      const a3 = await make(A);
      await tx.order.update({ where: { id: a3 }, data: { amount: 5_000 } }); // en attente
      const a4 = await make(A);
      await tx.order.update({ where: { id: a4 }, data: { status: "REMBOURSE", paidAt: days(2), amount: 7_000 } });
      await registerClient(A, fiche("3000", iso(2), "+226 70000001"), {}, tx);
      await registerClient(A, fiche("7500", iso(1), "+226 70000002"), {}, tx);
      const archived = await registerClient(A, fiche("9999", iso(1), "+226 70000003"), {}, tx);
      if (!archived.ok) throw new Error("fiche refusée");
      await tx.whatsappClient.update({ where: { id: archived.client.id }, data: { archivedAt: NOW } });
      // Données de B : ne doivent JAMAIS apparaître chez A
      const b1 = await make(B);
      await tx.order.update({ where: { id: b1 }, data: { status: "PAYE", paidAt: days(1), amount: 88_000 } });
      await registerClient(B, fiche("50000", iso(1), "+226 70000004"), {}, tx);

      const c = await loadCommission(A.id, NOW, tx);
      // Base : 10 000 + 4 000 (commandes payées) + 3 000 + 7 500 (fiches) = 24 500 ; 40 % par ligne
      ok("base = commandes payées + fiches non archivées ; remboursée, en attente et archivée exclues", () => {
        assert.equal(c.statement.totals.manual, 14_000);
        assert.equal(c.statement.totals.whatsapp, 10_500);
        assert.equal(c.statement.totals.base, 24_500);
      });
      ok("commission = 40 % ligne par ligne (4000 + 1600 + 1200 + 3000)", () => {
        assert.equal(c.currentRateBp, 4000);
        assert.equal(c.statement.totals.commission, 4000 + 1600 + 1200 + 3000);
        assert.equal(c.lines.length, 4);
        assert.ok(c.lines.every((line) => line.rateBp === 4000));
      });
      ok("commission à venir : la commande en attente (5 000 → 2 000)", () => {
        assert.deepEqual(c.upcoming, { count: 1, amount: 5_000, commission: 2_000 });
      });
      ok("A ne voit rien de B (88 000 et 50 000 absents)", () => {
        assert.ok(c.lines.every((line) => line.amount !== 88_000 && line.amount !== 50_000));
        assert.equal(c.statement.totals.base, 24_500);
      });

      // --- ventes dont l'assistant a noté lui-même le paiement : repérées avec son motif -------
      await tx.payment.create({ data: { orderId: a1, provider: "WHATSAPP_MANUAL", providerRef: `manual:${a1}`, amount: 10_000, status: "validated_by_assistant" } });
      await tx.adminAuditLog.create({ data: { adminId: A.id, action: "order.assistant_paid", entity: "order", entityId: a1, summary: "Paiement confirmé par l'assistant : Wave, réf. 4471" } });
      await tx.payment.create({ data: { orderId: a2, provider: "WHATSAPP_MANUAL", providerRef: `manual:${a2}`, amount: 4_000, status: "validated_by_admin" } });
      const flagged = await loadCommission(A.id, NOW, tx);
      const lineOf = (id: string) => flagged.lines.find((line) => line.ref === id.slice(0, 8).toUpperCase());
      ok("vente validée par l'assistant : marquée, avec le motif qu'il a écrit", () => {
        assert.deepEqual(lineOf(a1)?.validation, { byThisAssistant: true, note: "Wave, réf. 4471" });
      });
      ok("vente validée par le propriétaire : aucune marque ; les fiches WhatsApp non plus", () => {
        assert.equal(lineOf(a2)?.validation, undefined);
        assert.ok(flagged.lines.filter((line) => line.kind === "WHATSAPP").every((line) => !line.validation));
      });
      ok("la marque ne change aucun montant", () => {
        assert.deepEqual(flagged.statement.totals, c.statement.totals);
      });

      // --- cohérence avec le tableau de bord --------------------------------------------------
      const board = await loadAssistantDashboard(A, 30, NOW, tx);
      ok("le chiffre d'affaires du tableau de bord est exactement la base de la commission", () =>
        assert.equal(board.dashboard.revenue.total.current, c.statement.totals.base));
      ok("tableau de bord : les tuiles de commission reprennent le relevé (taux, période, reste à verser, à venir)", () => {
        assert.equal(board.commission?.rateBp, 4000);
        assert.equal(board.commission?.period, c.statement.totals.commission);
        assert.equal(board.commission?.balance, c.statement.totals.balance);
        assert.equal(board.commission?.upcoming, c.upcoming.commission);
      });

      // --- changement de taux : le passé ne bouge pas -----------------------------------------
      const later = await setCommissionRate(ADMIN, A.id, 5000, today, tx);
      const a5 = await make(A);
      await tx.order.update({ where: { id: a5 }, data: { status: "PAYE", paidAt: NOW, amount: 2_000 } });
      const c2 = await loadCommission(A.id, NOW, tx);
      ok("nouveau taux 50 % à partir d'aujourd'hui : les anciennes lignes gardent 40 %", () => {
        assert.equal(later.ok, true);
        assert.equal(c2.currentRateBp, 5000);
        assert.equal(c2.lines.filter((l) => l.rateBp === 4000).length, 4);
        const todayLine = c2.lines.find((l) => l.amount === 2_000);
        assert.equal(todayLine?.rateBp, 5000);
        assert.equal(todayLine?.commission, 1_000);
        assert.equal(c2.statement.totals.commission, 9_800 + 1_000);
      });
      const fix = await setCommissionRate(ADMIN, A.id, 4500, today, tx);
      const rates = await tx.commissionRate.count({ where: { assistantId: A.id } });
      ok("corriger la même date remplace l'étape (pas de doublon)", () => {
        assert.equal(fix.ok, true);
        assert.equal(rates, 2);
      });
      const badRate = await setCommissionRate(ADMIN, A.id, 10_001, today, tx);
      const badDate = await setCommissionRate(ADMIN, A.id, 4000, "2026-02-31", tx);
      const notAssistant = await setCommissionRate(ADMIN, pc.id, 4000, today, tx);
      ok("taux hors bornes, date impossible, profil non assistant : refusés", () => {
        assert.equal(!badRate.ok && badRate.code, "invalid");
        assert.equal(!badDate.ok && badDate.code, "invalid");
        assert.equal(!notAssistant.ok && notAssistant.code, "not_found");
      });

      // --- versements -------------------------------------------------------------------------
      const total = (await loadCommission(A.id, NOW, tx)).statement.totals.commission;
      const p1 = await recordPayout(ADMIN, A.id, { amount: 5_000, paidOn: iso(1), method: "Mobile Money", note: "Acompte" }, today, tx);
      const p2 = await recordPayout(ADMIN, A.id, { amount: 2_000, paidOn: today, method: "Espèces", note: "" }, today, tx);
      const afterPay = await loadCommission(A.id, NOW, tx);
      ok("deux versements : versé et reste à verser", () => {
        assert.equal(p1.ok && p2.ok, true);
        assert.equal(afterPay.statement.totals.paid, 7_000);
        assert.equal(afterPay.statement.totals.balance, total - 7_000);
      });
      const refusals = await Promise.all([
        recordPayout(ADMIN, A.id, { amount: 0, paidOn: today, method: "Espèces", note: "" }, today, tx),
        recordPayout(ADMIN, A.id, { amount: 1000, paidOn: "2099-01-01", method: "Espèces", note: "" }, today, tx),
        recordPayout(ADMIN, A.id, { amount: 1000, paidOn: today, method: "Troc", note: "" }, today, tx),
        recordPayout(ADMIN, A.id, { amount: 1.5, paidOn: today, method: "Espèces", note: "" }, today, tx),
        recordPayout(ADMIN, pc.id, { amount: 1000, paidOn: today, method: "Espèces", note: "" }, today, tx),
      ]);
      ok("versement invalide (zéro, futur, mode inconnu, décimal, non assistant) : refusé", () =>
        assert.ok(refusals.every((r) => !r.ok)));
      const noReason = await voidPayout(ADMIN, p1.ok ? p1.id : "", "x", tx);
      const voided = await voidPayout(ADMIN, p1.ok ? p1.id : "", "Saisi par erreur", tx);
      const afterVoid = await loadCommission(A.id, NOW, tx);
      ok("annulation : motif obligatoire, le versement sort du total, la trace reste", () => {
        assert.equal(!noReason.ok && noReason.code, "invalid");
        assert.equal(voided.ok, true);
        assert.equal(afterVoid.statement.totals.paid, 2_000);
        const kept = afterVoid.payouts.find((p) => p.id === (p1.ok ? p1.id : ""));
        assert.ok(kept?.voidedAt);
        assert.equal(kept?.voidReason, "Saisi par erreur");
      });
      const advance = await recordPayout(ADMIN, A.id, { amount: 50_000, paidOn: today, method: "Virement", note: "Avance" }, today, tx);
      const adv = await loadCommission(A.id, NOW, tx);
      ok("avance supérieure au solde : acceptée et affichée en négatif", () => {
        assert.equal(advance.ok, true);
        assert.ok(adv.statement.totals.balance < 0);
      });

      // --- cloisonnement : B n'a ni taux ni versement ----------------------------------------
      const cb = await loadCommission(B.id, NOW, tx);
      ok("assistant B : aucun taux, aucun versement de A", () => {
        assert.equal(cb.currentRateBp, 0);
        assert.equal(cb.payouts.length, 0);
        assert.equal(cb.statement.totals.base, 88_000 + 50_000);
        assert.equal(cb.statement.totals.commission, 0);
      });

      // --- le propriétaire voit la commission de chaque assistant dans l'écran Équipe -----------
      const team = await getTeamOverview(new Date(), tx);
      const teamA = team.find((member) => member.id === A.id);
      const teamB = team.find((member) => member.id === B.id);
      ok("équipe : gagnée, versée et reste à verser de l'assistant A (avance comprise)", () => {
        assert.equal(teamA?.commission?.rateBp, adv.currentRateBp);
        assert.equal(teamA?.commission?.earned, adv.statement.totals.commission);
        assert.equal(teamA?.commission?.paid, adv.statement.totals.paid);
        assert.equal(teamA?.commission?.balance, adv.statement.totals.balance);
        assert.ok((teamA?.commission?.balance ?? 0) < 0);
      });
      ok("équipe : l'assistant B n'a ni taux ni commission", () => {
        assert.equal(teamB?.commission?.rateBp, 0);
        assert.equal(teamB?.commission?.earned, 0);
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
