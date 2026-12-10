/**
 * Bout en bout de l'écran « Équipe » contre la VRAIE base, dans une transaction annulée :
 * un profil client est promu assistant le temps du test (rôle, commande, relance), le
 * propriétaire en voit l'activité, puis tout est annulé.
 *
 *   node --env-file=.env --conditions=react-server --import tsx scripts/e2e/equipe.e2e.mts
 */
import assert from "node:assert/strict";
import { prisma } from "../../lib/prisma/client";
import { applyWhatsappMigration } from "./whatsapp-migration";
import { createManualOrder } from "../../lib/manual-order";
import { CHASE_EVENT_TYPE } from "../../lib/assistant/rules";
import { addOrderEvent } from "../../lib/orders";
import { getTeamOverview } from "../../lib/team/queries";
import { getAllProducts } from "../../lib/catalog/live";

class Rollback extends Error {}

let passed = 0;
function ok(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`OK   ${name}`);
}

const roleCounts = async () => ({
  assistants: await prisma.profile.count({ where: { role: "ASSISTANT" } }),
  admins: await prisma.profile.count({ where: { role: "ADMIN" } }),
  manual: await prisma.order.count({ where: { createdById: { not: null } } }),
});
const before = await roleCounts();

const candidate = await prisma.profile.findFirst({
  where: { role: "CLIENT", email: { not: null } },
  select: { id: true, name: true, email: true },
});
if (!candidate) throw new Error("Aucun profil de référence.");

const products = await getAllProducts();
const inDb = new Set((await prisma.product.findMany({ select: { slug: true } })).map((p) => p.slug));
const product = products.find((p) => p.delivery !== "cle-physique" && inDb.has(p.slug));
if (!product) throw new Error("Aucun produit numérique en base.");

try {
  await prisma.$transaction(async (tx) => {
    // Promotion (comme l'action « Ajouter comme assistant »)
    await tx.profile.update({ where: { id: candidate.id }, data: { role: "ASSISTANT" } });

    // Tolérance : si la table des clients WhatsApp n'existe pas encore (code déployé avant la
    // migration), l'écran Équipe fonctionne comme avant. On simule l'erreur sans casser la transaction.
    // Les tables des clients WhatsApp, des taux et des versements n'existent pas encore : on simule l'erreur
    // de la base SANS toucher la transaction (une vraie erreur SQL l'abîmerait).
    const missing = (table: string) => ({
      value: {
        findMany: async () => {
          throw new Error(`relation "${table}" does not exist`);
        },
      },
    });
    const noTable = Object.create(tx, {
      whatsappClient: missing("whatsapp_clients"),
      commissionRate: missing("assistant_commission_rates"),
      commissionPayout: missing("assistant_commission_payouts"),
      assistantAbsence: missing("assistant_absences"),
    });
    const tolerant = await getTeamOverview(new Date(), noTable);
    ok("équipe : table des clients absente → l'écran fonctionne, compteurs à zéro", () => {
      const me = tolerant.find((member) => member.id === candidate.id);
      assert.ok(me);
      assert.equal(me.clients.summary.total, 0);
      assert.deepEqual(me.clients.recent, []);
      assert.equal(me.commission, null);
    });

    await applyWhatsappMigration(tx);
    const empty = await getTeamOverview(new Date(), tx);
    const emptyMe = empty.find((member) => member.id === candidate.id);
    ok("équipe : l'assistant apparaît, sans aucune activité au départ", () => {
      assert.ok(emptyMe);
      assert.equal(emptyMe.orders.total, 0);
      assert.equal(emptyMe.chases.total, 0);
      assert.equal(emptyMe.lastActivity, null);
    });
    const adminIds = (
      await tx.profile.findMany({ where: { role: "ADMIN" }, select: { id: true } })
    ).map((row) => row.id);
    ok("équipe : aucun administrateur n'est listé comme assistant", () =>
      assert.ok(adminIds.length > 0 && !empty.some((member) => adminIds.includes(member.id))),
    );

    // Une commande manuelle et une relance
    const made = await createManualOrder({
      creator: { id: candidate.id, email: candidate.email, name: candidate.name, role: "ASSISTANT" },
      input: {
        clientEmail: candidate.email!,
        productSlug: product.slug,
        quantity: 1,
        shipping: { city: "", address: "", phone: "" },
        reason: "test de bout en bout",
        markPaid: false,
      },
      db: tx,
      resolveClient: async () => ({ profile: { id: candidate.id }, createdAccount: false }),
    });
    if (!made.ok) throw new Error(made.message);
    await addOrderEvent(
      made.orderId,
      CHASE_EVENT_TYPE,
      "Client relancé par l'assistant.",
      candidate.email,
      tx,
    );

    const now = new Date();
    const overview = await getTeamOverview(now, tx);
    const me = overview.find((member) => member.id === candidate.id);
    ok("équipe : 1 commande créée aujourd'hui, en attente de paiement", () => {
      assert.equal(me?.orders.total, 1);
      assert.equal(me?.orders.today, 1);
      assert.equal(me?.orders.last7Days, 1);
      assert.equal(me?.orders.last30Days, 1);
      assert.equal(me?.orders.waiting, 1);
      assert.equal(me?.orders.paid, 0);
    });
    ok("équipe : le montant créé est celui du catalogue", () => {
      assert.equal(me?.orders.amountCreated, product.price);
      assert.equal(me?.orders.amountPaid, 0);
    });
    ok("équipe : la relance notée est comptée", () => {
      assert.equal(me?.chases.total, 1);
      assert.equal(me?.chases.today, 1);
    });
    ok("équipe : dernière activité et dernière commande", () => {
      assert.ok(me?.lastActivity);
      assert.equal(me?.recent.length, 1);
      assert.equal(me?.recent[0].id, made.orderId);
      assert.equal(me?.recent[0].status, "EN_ATTENTE");
    });

    // Retrait (comme l'action « Retirer ») : le compte redevient client, la commande reste
    await tx.profile.update({ where: { id: candidate.id }, data: { role: "CLIENT" } });
    const afterRemoval = await getTeamOverview(now, tx);
    ok("retrait : il n'est plus dans l'équipe", () =>
      assert.ok(!afterRemoval.some((member) => member.id === candidate.id)),
    );
    const kept = await tx.order.findUnique({
      where: { id: made.orderId },
      select: { createdById: true },
    });
    ok("retrait : la commande qu'il a créée reste attribuée", () =>
      assert.equal(kept?.createdById, candidate.id),
    );

    throw new Rollback();
  }, { timeout: 180_000, maxWait: 30_000 });
} catch (error) {
  if (!(error instanceof Rollback)) throw error;
}

const after = await roleCounts();
ok(`rien conservé en base (${JSON.stringify(before)} → ${JSON.stringify(after)})`, () =>
  assert.deepEqual(after, before),
);
console.log(`\n${passed} contrôles réussis.`);
process.exit(0);
