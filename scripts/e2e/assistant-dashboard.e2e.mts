/**
 * Bout en bout du tableau de bord de l'assistant contre la VRAIE base, dans une transaction
 * ANNULÉE à la fin : aucune commande, aucune fiche, aucun compte conservé, aucun e-mail envoyé.
 * Vérifie les chiffres ET le cloisonnement : l'assistant A ne voit jamais l'activité de B ni les
 * ventes de la boutique.
 *
 *   node --env-file=.env --conditions=react-server --import tsx scripts/e2e/assistant-dashboard.e2e.mts
 */
import assert from "node:assert/strict";
import { prisma } from "../../lib/prisma/client";
import { applyWhatsappMigration } from "./whatsapp-migration";
import { createManualOrder } from "../../lib/manual-order";
import { addOrderEvent } from "../../lib/orders";
import { actorLabel } from "../../lib/admin/audit";
import { CHASE_EVENT_TYPE } from "../../lib/assistant/rules";
import { loadAssistantDashboard } from "../../lib/assistant/dashboard-queries";
import { registerClient, type StaffActor } from "../../lib/whatsapp-clients/server";
import { clientSchema } from "../../lib/whatsapp-clients/rules";
import { getAllProducts } from "../../lib/catalog/live";

class Rollback extends Error {}

let passed = 0;
function ok(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`OK   ${name}`);
}

// Des profils CLIENT vierges (aucune commande créée par eux, aucune fiche) : les chiffres attendus ne
// dépendent alors d'aucune donnée réelle. Les deux premiers jouent les assistants A et B.
const profiles = await prisma.profile.findMany({
  where: { role: "CLIENT", email: { not: null }, createdOrders: { none: {} }, whatsappClients: { none: {} } },
  take: 4,
  orderBy: { createdAt: "asc" },
  select: { id: true, email: true, name: true },
});
if (profiles.length < 4) throw new Error("Il faut quatre profils clients vierges pour le test.");
const [pa, pb, buyer, otherBuyer] = profiles;

const products = await getAllProducts();
const inDb = new Set((await prisma.product.findMany({ select: { slug: true } })).map((row) => row.slug));
const product = products.find((item) => item.delivery !== "cle-physique" && inDb.has(item.slug));
if (!product) throw new Error("Aucun produit numérique en base.");

const NOW = new Date();
const hours = (h: number) => new Date(NOW.getTime() - h * 3_600_000);
const days = (d: number) => hours(d * 24);
const day = (d: number) => days(d).toISOString().slice(0, 10);
// Début de la journée (UTC) + 1 s : un paiement « du jour » quelle que soit l'heure du test.
const todayAt = new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate()) + 1000);

const A: StaffActor = { ...pa, role: "ASSISTANT" };
const B: StaffActor = { ...pb, role: "ASSISTANT" };

const fiche = (amount: string, servedOn: string, phone: string, extra: Record<string, string> = {}) => {
  const parsed = clientSchema(NOW).safeParse({
    firstName: "Test", lastName: "Client", phone, email: "", serviceName: "Activation de Windows 11",
    amountPaid: amount, servedOn, notes: "", ...extra,
  });
  if (!parsed.success) throw new Error(JSON.stringify(parsed.error.flatten().fieldErrors));
  return parsed.data;
};

try {
  await prisma.$transaction(
    async (tx) => {
      await applyWhatsappMigration(tx);
      await tx.profile.update({ where: { id: A.id }, data: { role: "ASSISTANT" } });
      await tx.profile.update({ where: { id: B.id }, data: { role: "ASSISTANT" } });

      const resolve = (client: typeof buyer) => async () => ({ profile: { id: client.id }, createdAccount: false });
      const input = (client: typeof buyer) => ({
        clientEmail: client.email!,
        productSlug: product.slug,
        quantity: 1,
        shipping: { city: "", address: "", phone: "" },
        reason: "test",
        markPaid: false,
      });
      const make = async (who: StaffActor, client: typeof buyer) => {
        const made = await createManualOrder({
          creator: { id: who.id, email: who.email ?? null, name: who.name ?? null, role: "ASSISTANT" },
          input: input(client),
          db: tx,
          resolveClient: resolve(client),
        });
        if (!made.ok) throw new Error(made.message);
        return made.orderId;
      };

      // --- Assistant A : 3 commandes manuelles (2 payées, 1 en attente) -----------------------
      const a1 = await make(A, buyer);
      const a2 = await make(A, buyer);
      const a3 = await make(A, otherBuyer);
      await tx.order.update({ where: { id: a1 }, data: { status: "PAYE", paidAt: days(2), amount: 4000 } });
      await tx.order.update({ where: { id: a2 }, data: { status: "PAYE", paidAt: todayAt, amount: 6000 } });
      await tx.order.update({ where: { id: a3 }, data: { amount: 5000 } });
      // Une commande payée il y a 40 jours : hors des 30 jours, dans la période précédente.
      const a4 = await make(A, otherBuyer);
      await tx.order.update({ where: { id: a4 }, data: { status: "PAYE", paidAt: days(40), amount: 2000, createdAt: days(41) } });

      // --- Assistant B : une commande payée, qui ne doit JAMAIS apparaître chez A -------------
      const b1 = await make(B, buyer);
      await tx.order.update({ where: { id: b1 }, data: { status: "PAYE", paidAt: hours(2), amount: 99_000 } });

      // --- Clients WhatsApp ------------------------------------------------------------------
      const w1 = await registerClient(A, fiche("3000", day(1), "+226 70000001"), {}, tx);
      const w2 = await registerClient(A, fiche("7000", day(5), "+226 70000002"), {}, tx);
      const w3 = await registerClient(A, fiche("", day(1), "+226 70000003"), {}, tx);
      await registerClient(B, fiche("50000", day(1), "+226 70000004"), {}, tx);
      if (!w1.ok || !w2.ok || !w3.ok) throw new Error("fiche refusée");
      await tx.whatsappClient.update({ where: { id: w2.client.id }, data: { receiptNumber: "REC-2026-900777", email: "x@exemple.com" } });

      // --- Relances : A relance la commande a3, qui est payée juste après ----------------------
      const label = actorLabel(A);
      await addOrderEvent(a3, CHASE_EVENT_TYPE, "Relance A", label, tx);
      // La relance date d'hier ; le paiement, d'aujourd'hui : « payée APRÈS la relance ».
      await tx.orderEvent.updateMany({ where: { orderId: a3, type: CHASE_EVENT_TYPE }, data: { createdAt: days(1) } });
      await tx.order.update({ where: { id: a3 }, data: { status: "PAYE", paidAt: todayAt } });
      // Une commande de la boutique relancée par B (jamais comptée chez A)
      await addOrderEvent(b1, CHASE_EVENT_TYPE, "Relance B", actorLabel(B), tx);

      const dataA = await loadAssistantDashboard(A, 30, NOW, tx);
      const dA = dataA.dashboard;
      ok("A : CA commandes manuelles = commandes PAYÉES de ses 30 jours (4000 + 6000 + 5000)", () =>
        assert.equal(dA.revenue.manual.current, 15_000));
      ok("A : CA WhatsApp = ses fiches avec montant (3000 + 7000), pas la fiche sans montant", () =>
        assert.equal(dA.revenue.whatsapp.current, 10_000));
      ok("A : total = somme des deux sources", () => assert.equal(dA.revenue.total.current, 25_000));
      ok("A : période précédente = la commande payée il y a 40 jours", () => {
        assert.equal(dA.revenue.manual.previous, 2000);
        assert.equal(dA.revenue.total.trend?.direction, "up");
      });
      ok("A : le graphique somme exactement le chiffre d'affaires", () => {
        assert.equal(dA.chart.length, 30);
        assert.equal(dA.chart.reduce((s, b) => s + b.manual, 0), dA.revenue.manual.current);
        assert.equal(dA.chart.reduce((s, b) => s + b.whatsapp, 0), dA.revenue.whatsapp.current);
      });
      ok("A : ne voit AUCUN chiffre de B (99 000 et 50 000 absents)", () => {
        assert.ok(dA.revenue.total.current < 99_000);
        assert.equal(dA.revenue.whatsapp.current, 10_000);
      });
      ok("A : clients WhatsApp enregistrés, avec e-mail, avec reçu", () => {
        assert.equal(dA.clients.registered.current, 3);
        assert.equal(dA.clients.withEmail, 1);
        assert.equal(dA.clients.receipts, 1);
      });
      ok("A : relance suivie d'un paiement = « payée après relance »", () => {
        assert.equal(dA.followUps.chased.current, 1);
        assert.equal(dA.followUps.recoveredCount, 1);
        assert.equal(dA.followUps.recoveredAmount, 5000);
        assert.equal(dA.followUps.successRate, 100);
      });
      ok("A : la relance de B n'est pas comptée chez A", () => assert.equal(dA.followUps.chased.current, 1));
      ok("A : dernières ventes = ses commandes payées seulement (jamais celle de B)", () => {
        assert.ok(dataA.recentSales.length >= 2);
        assert.ok(dataA.recentSales.every((sale) => sale.amount !== 99_000));
      });
      ok("A : derniers clients = ses fiches seulement", () => {
        assert.equal(dataA.recentClients.length, 3);
        assert.ok(dataA.recentClients.every((client) => client.createdById === A.id));
      });

      const dataB = await loadAssistantDashboard(B, 30, NOW, tx);
      ok("B : voit ses chiffres (99 000 et 50 000) et pas ceux de A", () => {
        assert.equal(dataB.dashboard.revenue.manual.current, 99_000);
        assert.equal(dataB.dashboard.revenue.whatsapp.current, 50_000);
        assert.equal(dataB.dashboard.clients.registered.current, 1);
      });

      const today = await loadAssistantDashboard(A, 1, NOW, tx);
      ok("A, « aujourd'hui » : seulement les paiements du jour (a2 et a3)", () => {
        assert.equal(today.dashboard.revenue.manual.current, 6000 + 5000);
        assert.equal(today.dashboard.chart.length, 1);
      });

      const long = await loadAssistantDashboard(A, 90, NOW, tx);
      ok("A, 90 jours : inclut la commande payée il y a 40 jours, 30 groupes de 3 jours", () => {
        assert.equal(long.dashboard.revenue.manual.current, 17_000);
        assert.equal(long.dashboard.chart.length, 30);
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

const left = await prisma.$queryRaw<{ n: number }[]>`select count(*)::int n from whatsapp_clients`;
const assistants = await prisma.profile.count({ where: { role: "ASSISTANT" } });
console.log(`\nFiches restantes après annulation : ${left[0].n} · assistants en base : ${assistants}`);
console.log(`${passed} contrôles réussis`);
await prisma.$disconnect();
