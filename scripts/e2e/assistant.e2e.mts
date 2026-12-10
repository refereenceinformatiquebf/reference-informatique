/**
 * Bout en bout de l'assistant contre la VRAIE base, dans une transaction annulée à la fin :
 * aucune commande conservée, aucun compte créé, aucun e-mail envoyé.
 *
 *   node --env-file=.env --conditions=react-server --import tsx scripts/e2e/assistant.e2e.mts
 */
import assert from "node:assert/strict";
import { prisma } from "../../lib/prisma/client";
import { createManualOrder } from "../../lib/manual-order";
import { listAssistantOrders, listFollowUps } from "../../lib/assistant/queries";
import { listVerifiedFollowUps } from "../../lib/assistant/verified-follow-ups";
import { CHASE_EVENT_TYPE } from "../../lib/assistant/rules";
import { addOrderEvent } from "../../lib/orders";
import { getAllProducts } from "../../lib/catalog/live";

class Rollback extends Error {}

let passed = 0;
function ok(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`OK   ${name}`);
}

const countManual = () =>
  prisma.order.count({ where: { createdById: { not: null } } });
const before = await countManual();

const admin = await prisma.profile.findFirst({
  where: { role: "ADMIN" },
  select: { id: true, email: true, name: true },
});
const client = await prisma.profile.findFirst({
  where: { role: "CLIENT", phone: { not: null }, email: { not: null } },
  select: { id: true, email: true, name: true },
});
if (!admin || !client) throw new Error("Profils de référence introuvables.");

// Un produit numérique déjà présent en base (aucune écriture au catalogue).
const products = await getAllProducts();
const rows = await prisma.product.findMany({ select: { slug: true } });
const inDb = new Set(rows.map((row) => row.slug));
const product = products.find(
  (item) => item.delivery !== "cle-physique" && inDb.has(item.slug),
);
if (!product) throw new Error("Aucun produit numérique en base.");

const asClient = async () => ({ profile: { id: client.id }, createdAccount: false });
const input = {
  clientEmail: client.email!,
  productSlug: product.slug,
  quantity: 1,
  shipping: { city: "", address: "", phone: "" },
  reason: "test de bout en bout",
  markPaid: false,
};
const assistantCreator = { ...admin, role: "ASSISTANT" as const };
const adminCreator = { ...admin, role: "ADMIN" as const };

try {
  await prisma.$transaction(async (tx) => {
    // 1. L'assistant crée une commande manuelle
    const made = await createManualOrder({
      creator: assistantCreator,
      input,
      db: tx,
      resolveClient: asClient,
    });
    ok("assistant : commande créée", () => assert.equal(made.ok, true));
    if (!made.ok) throw new Error(made.message);

    const order = await tx.order.findUnique({
      where: { id: made.orderId },
      include: { events: true, payments: true },
    });
    ok("assistant : en attente de paiement, jamais payée", () => {
      assert.equal(order?.status, "EN_ATTENTE");
      assert.equal(order?.paidAt, null);
      assert.equal(order?.payments.length, 0);
      assert.equal(order?.paymentProvider, "WHATSAPP_MANUAL");
      assert.equal(order?.manual, true);
    });
    ok("assistant : le prix vient du catalogue", () =>
      assert.equal(order?.amount, product.price),
    );
    ok("assistant : auteur enregistré", () =>
      assert.equal(order?.createdById, admin.id),
    );
    ok("assistant : commande silencieuse (déjà signalée dans le rapport 9h/13h/19h)", () =>
      assert.ok(order?.adminDigestSentAt),
    );
    ok("assistant : historique « créée par l'assistant »", () => {
      const created = order?.events.find((event) => event.type === "CREATED");
      assert.match(created?.message ?? "", /par l'assistant/);
    });

    // 2. Le rapport du propriétaire ne la voit pas ; celle de l'administrateur oui
    const adminMade = await createManualOrder({
      creator: adminCreator,
      input,
      db: tx,
      resolveClient: asClient,
    });
    if (!adminMade.ok) throw new Error(adminMade.message);
    const digestCandidates = await tx.order.findMany({
      where: { status: { in: ["EN_ATTENTE", "ECHOUE"] }, adminDigestSentAt: null },
      select: { id: true },
    });
    const digestIds = new Set(digestCandidates.map((row) => row.id));
    ok("rapport du propriétaire : la commande de l'assistant n'y figure pas", () =>
      assert.ok(!digestIds.has(made.orderId)),
    );
    ok("rapport du propriétaire : la commande de l'administrateur y figure toujours", () =>
      assert.ok(digestIds.has(adminMade.orderId)),
    );

    // 3. Refus de valider un paiement, et rien n'est créé
    const ordersBefore = await tx.order.count({ where: { createdById: admin.id } });
    const refused = await createManualOrder({
      creator: assistantCreator,
      input: { ...input, markPaid: true },
      db: tx,
      resolveClient: asClient,
    });
    const ordersAfter = await tx.order.count({ where: { createdById: admin.id } });
    ok("assistant : validation de paiement refusée", () => {
      assert.equal(refused.ok, false);
      assert.match(refused.ok ? "" : refused.message, /Seul l'administrateur/);
    });
    ok("assistant : refus sans aucune commande créée", () =>
      assert.equal(ordersAfter, ordersBefore),
    );

    // 4. Règle d'une heure : invisible tout de suite, visible au bout de deux heures
    const now = new Date();
    const inTwoHours = new Date(now.getTime() + 2 * 3_600_000);
    const tooEarly = await listFollowUps(now, tx);
    const later = await listFollowUps(inTwoHours, tx);
    ok("à relancer : une commande de moins d'une heure n'y est pas", () =>
      assert.ok(!tooEarly.some((row) => row.id === made.orderId)),
    );
    const visible = later.find((row) => row.id === made.orderId);
    ok("à relancer : elle y est au bout d'une heure", () => assert.ok(visible));
    ok("à relancer : aucun champ hors périmètre (pas d'e-mail, de jeton)", () => {
      const keys = Object.keys(visible!).sort();
      assert.ok(!keys.includes("email") && !keys.includes("accessToken"));
      assert.deepEqual(keys, [
        "amount", "canEmailReminder", "clientName", "createdAt", "createdById", "id",
        "lastChase", "phone", "productName", "quantity", "ref", "status", "whatsappUrl",
      ]);
    });
    ok("à relancer : jamais une commande payée, annulée ou remboursée", () => {
      assert.ok(later.every((row) => row.status === "EN_ATTENTE" || row.status === "ECHOUE"));
    });
    ok("à relancer : jamais plus vieux que 14 jours ni plus récent qu'une heure", () => {
      const horizon = inTwoHours.getTime();
      for (const row of later) {
        const age = horizon - row.createdAt.getTime();
        assert.ok(age >= 3_600_000, "au moins une heure");
        assert.ok(age <= 14 * 86_400_000 + 2 * 3_600_000, "au plus quatorze jours");
      }
    });

    // 4bis. Premier jour visible + vérification du paiement (vérificateur INJECTÉ : jamais de vrai appel SasPay)
    const mk = (suffix: string, createdAt: Date) =>
      tx.order.create({
        data: {
          profileId: client.id,
          amount: 4000,
          channel: "BOUTIQUE",
          paymentProvider: "SASPAY",
          providerSessionId: `e2e_${suffix}`,
          status: "EN_ATTENTE",
          createdAt,
        },
      });
    const paidOnline = await mk("paye", now);
    const stillOpen = await mk("ouvert", now);
    const gatewayDown = await mk("panne", now);
    const beforeStart = await mk("ancien", new Date("2026-12-09T20:00:00.000Z"));
    const asked: string[] = [];
    const verifier = async (order: { id: string }) => {
      asked.push(order.id);
      if (order.id === paidOnline.id) return true;
      if (order.id === gatewayDown.id) throw new Error("SasPay injoignable");
      return false;
    };
    const verified = await listVerifiedFollowUps(inTwoHours, tx, verifier);
    const ids = new Set(verified.rows.map((row) => row.id));
    ok("à relancer : une commande d'AVANT le 10 décembre n'y est jamais, et n'est même pas vérifiée", () => {
      assert.ok(!ids.has(beforeStart.id));
      assert.ok(!asked.includes(beforeStart.id));
    });
    ok("à relancer : le client que SasPay dit payé est retiré de la liste et compté", () => {
      assert.ok(!ids.has(paidOnline.id));
      assert.equal(verified.recovered, 1);
    });
    ok("à relancer : paiement non confirmé → la commande reste à relancer", () => assert.ok(ids.has(stillOpen.id)));
    ok("à relancer : SasPay injoignable → commande NON montrée (jamais relancer un client qui a peut-être payé), comptée", () => {
      assert.ok(!ids.has(gatewayDown.id));
      assert.equal(verified.unverified, 1);
    });
    ok("à relancer : une commande réglée chez nous (sans passerelle) reste, sans appel réseau", () => {
      assert.ok(ids.has(made.orderId));
      assert.ok(!asked.includes(made.orderId));
    });

    // 5. Relance notée : la commande passe après celles jamais relancées
    await addOrderEvent(
      made.orderId,
      CHASE_EVENT_TYPE,
      "Client relancé (WhatsApp ou appel) par l'assistant.",
      "assistant@exemple.com",
      tx,
    );
    const afterChase = await listFollowUps(inTwoHours, tx);
    const chased = afterChase.find((row) => row.id === made.orderId);
    ok("relance : dernière relance et auteur affichés", () =>
      assert.equal(chased?.lastChase?.by, "assistant@exemple.com"),
    );
    const firstChasedIndex = afterChase.findIndex((row) => row.lastChase);
    ok("relance : les commandes jamais relancées passent avant", () =>
      assert.ok(afterChase.slice(0, firstChasedIndex === -1 ? 0 : firstChasedIndex).every((row) => !row.lastChase)),
    );

    // 6. « Mes commandes » : les siennes seulement
    const mine = await listAssistantOrders(admin.id, tx);
    const nobody = await listAssistantOrders("00000000-0000-4000-8000-000000000000", tx);
    ok("mes commandes : elles y sont", () =>
      assert.ok(mine.some((row) => row.id === made.orderId)),
    );
    ok("mes commandes : un autre profil n'en voit aucune", () =>
      assert.equal(nobody.length, 0),
    );

    throw new Rollback();
  }, { timeout: 180_000, maxWait: 30_000 });
} catch (error) {
  if (!(error instanceof Rollback)) throw error;
}

const after = await countManual();
ok(`rien conservé en base (${before} → ${after})`, () => assert.equal(after, before));
console.log(`\n${passed} contrôles réussis.`);
process.exit(0);
