/**
 * Bout en bout de la commande de la clé contre la VRAIE base, dans une transaction ANNULÉE : aucune
 * commande, aucun compte, aucun e-mail n'est conservé ni envoyé.
 *
 *   node --env-file=.env --conditions=react-server --import tsx scripts/e2e/key-order.e2e.mts
 */
import assert from "node:assert/strict";
import { prisma } from "../../lib/prisma/client";
import { getProduct } from "../../lib/catalog/live";
import { listFollowUps } from "../../lib/assistant/queries";
import { dayOf } from "../../lib/availability/rules";
import { placeholderEmail } from "../../lib/checkout/placeholder-email";
import { resolveKeyClient, saveKeyOrder } from "../../lib/key-order/server";
import {
  KEY_SLUG,
  burkinaPhone,
  keyOrderSchema,
  wishFromNote,
} from "../../lib/key-order/rules";

class Rollback extends Error {}

let passed = 0;
function ok(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`OK   ${name}`);
}

const product = await getProduct(KEY_SLUG);
const row = await prisma.product.findUnique({ where: { slug: KEY_SLUG } });
const client = await prisma.profile.findFirst({
  where: { role: "CLIENT", phone: { not: null }, orders: { none: {} } },
  select: { id: true },
});
if (!product || !row || !client) throw new Error("Données de référence introuvables.");

const today = dayOf(new Date());
const parse = (over: Record<string, string> = {}) =>
  keyOrderSchema(today).parse({
    firstName: "Awa",
    lastName: "Essai",
    phone: "+226 70 12 34 56",
    city: "Ouagadougou",
    address: "Cissin, près de la station",
    when: "asap",
    quantity: "1",
    email: "",
    ...over,
  });
const signals = { clientIp: "203.0.113.7", userAgent: "e2e", fbp: null, fbc: null };

const before = await prisma.order.count();
try {
  await prisma.$transaction(
    async (tx) => {
      // 0. Le numéro saisi devient le numéro de contact du client (même s'il en avait un autre)
      const known = await tx.profile.findUniqueOrThrow({ where: { id: client.id } });
      const ensureExisting = async () => ({ profile: known, createdAccount: false });
      const resolved = await resolveKeyClient(parse(), { ensure: ensureExisting, db: tx });
      ok("un ancien client qui commande avec un autre numéro : c'est ce numéro qui sert à le joindre", () => {
        assert.notEqual(known.phone, burkinaPhone("70123456"));
        assert.equal(resolved.profile.phone, burkinaPhone("70123456"));
        assert.equal(resolved.profile.country, known.country ?? "Burkina Faso");
      });
      // Compte technique (commande sans e-mail) : son adresse n'apparaît jamais sur le profil.
      await tx.profile.update({
        where: { id: client.id },
        data: { email: placeholderEmail("22670123456") },
      });
      const technical = await tx.profile.findUniqueOrThrow({ where: { id: client.id } });
      const resolvedTechnical = await resolveKeyClient(parse(), {
        ensure: async () => ({ profile: technical, createdAccount: false }),
        db: tx,
      });
      ok("commande sans e-mail : l'adresse technique est effacée du profil et jamais renvoyée", () => {
        assert.equal(resolvedTechnical.profile.email, null);
        assert.equal(resolvedTechnical.email, null);
      });

      // 1. Première commande
      const first = await saveKeyOrder({
        profileId: client.id,
        productId: row.id,
        unitPrice: product.price,
        input: parse(),
        signals,
        db: tx,
      });
      const order = await tx.order.findUnique({
        where: { id: first.orderId },
        include: { events: true },
      });
      ok("commande créée, en attente, via WhatsApp (paiement par Mobile Money après confirmation)", () => {
        assert.equal(first.isNew, true);
        assert.equal(order?.status, "EN_ATTENTE");
        assert.equal(order?.channel, "WHATSAPP");
        assert.equal(order?.paymentProvider, "WHATSAPP_MANUAL");
      });
      ok("le montant est celui du catalogue × quantité (12 000 F)", () => {
        assert.equal(order?.amount, product.price);
        assert.equal(order?.unitPrice, product.price);
        assert.equal(order?.quantity, 1);
      });
      ok("livraison : ville, repère et numéro au format du site", () => {
        assert.equal(order?.shippingCity, "Ouagadougou");
        assert.equal(order?.shippingAddress, "Cissin, près de la station");
        assert.equal(order?.shippingPhone, burkinaPhone("70123456"));
      });
      ok("jour voulu dans la note ; jeton de suivi créé ; signaux Meta gardés", () => {
        assert.equal(wishFromNote(order?.internalNote), "le plus tôt possible");
        assert.ok(order?.accessToken);
        assert.equal(order?.clientIp, "203.0.113.7");
      });
      ok("historique : « créée depuis la page de vente »", () => {
        const created = order?.events.find((event) => event.type === "CREATED");
        assert.match(created?.message ?? "", /page de vente de la clé/);
      });

      // 2. Le client renvoie le formulaire : même commande, mise à jour, aucun doublon
      const second = await saveKeyOrder({
        profileId: client.id,
        productId: row.id,
        unitPrice: product.price,
        input: parse({ quantity: "3", city: "Bobo-Dioulasso" }),
        signals,
        db: tx,
      });
      const again = await tx.order.findMany({
        where: { profileId: client.id, productId: row.id },
      });
      ok("renvoi du formulaire : la même commande est mise à jour, sans doublon", () => {
        assert.equal(second.isNew, false);
        assert.equal(second.orderId, first.orderId);
        assert.equal(again.length, 1);
        assert.equal(again[0].quantity, 3);
        assert.equal(again[0].amount, product.price * 3);
        assert.equal(again[0].shippingCity, "Bobo-Dioulasso");
      });

      // 3. L'assistant la voit au bout d'une heure, avec un message de relance sans lien de paiement
      const inTwoHours = new Date(Date.now() + 2 * 3_600_000);
      const followUps = await listFollowUps(inTwoHours, tx);
      const mine = followUps.find((item) => item.id === first.orderId);
      ok("« À relancer » : la commande y est au bout d'une heure, avec le lien WhatsApp du client", () => {
        assert.ok(mine);
        assert.match(mine.whatsappUrl ?? "", /^https:\/\/wa\.me\/22670123456\?text=/);
      });
      ok("le message de relance ne cite aucune adresse technique ni lien de paiement", () => {
        const message = decodeURIComponent(mine?.whatsappUrl ?? "");
        assert.doesNotMatch(message, /sans-email/);
        assert.doesNotMatch(message, /\/commande\//);
      });

      // 4. Une fois payée (« Valider »), elle quitte la liste de l'assistant
      await tx.order.update({
        where: { id: first.orderId },
        data: { status: "PAYE", paidAt: new Date() },
      });
      const afterPayment = await listFollowUps(inTwoHours, tx);
      ok("payée : elle disparaît de la liste de l'assistant", () =>
        assert.ok(!afterPayment.some((item) => item.id === first.orderId)),
      );

      throw new Rollback();
    },
    { timeout: 180_000, maxWait: 30_000 },
  );
} catch (error) {
  if (!(error instanceof Rollback)) throw error;
}

const after = await prisma.order.count();
ok(`rien conservé en base (${before} → ${after})`, () =>
  assert.equal(after, before),
);
console.log(`\n${passed} contrôles réussis.`);
process.exit(0);
