/**
 * Bout en bout de la base « Clients WhatsApp » contre la VRAIE base Postgres, dans une
 * transaction ANNULÉE à la fin : aucune ligne conservée, aucun e-mail envoyé.
 *
 * Tant que la migration n'est pas appliquée en production, le script la rejoue lui-même DANS la
 * transaction (Postgres sait annuler du DDL) : on teste donc le vrai schéma, sans rien créer.
 *
 *   node --env-file=.env --conditions=react-server --import tsx scripts/e2e/whatsapp-clients.e2e.mts
 */
import assert from "node:assert/strict";
import { prisma } from "../../lib/prisma/client";
import { applyWhatsappMigration } from "./whatsapp-migration";
import { getTeamOverview } from "../../lib/team/queries";
import {
  countByAuthor,
  deleteClient,
  getClient,
  getEmailsEnabled,
  issueReceipt,
  listAuthors,
  listClients,
  noteContact,
  registerClient,
  sendReceiptEmail,
  sendConfirmationEmail,
  setArchived,
  setEmailsEnabled,
  updateClient,
  usedServices,
  type ConfirmationParams,
  type StaffActor,
} from "../../lib/whatsapp-clients/server";
import { generateReceiptPdf } from "../../lib/receipts/pdf";
import { clientSchema, type ClientInput } from "../../lib/whatsapp-clients/rules";

class Rollback extends Error {}

let passed = 0;
function ok(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`OK   ${name}`);
}

const profiles = await prisma.profile.findMany({
  take: 3,
  orderBy: { createdAt: "asc" },
  select: { id: true, email: true, name: true },
});
if (profiles.length < 3) throw new Error("Il faut trois profils existants pour le test.");
const [p1, p2, p3] = profiles;
const admin: StaffActor = { ...p1, role: "ADMIN" };
const assistantA: StaffActor = { ...p2, role: "ASSISTANT" };
const assistantB: StaffActor = { ...p3, role: "ASSISTANT" };

const NOW = new Date("2026-12-10T12:00:00Z");
const parse = (over: Record<string, string> = {}): ClientInput => {
  const result = clientSchema(NOW).safeParse({
    firstName: "Awa",
    lastName: "Ouédraogo",
    phone: "+226 70123456",
    email: "awa@exemple.com",
    serviceName: "Activation de Windows 11",
    amountPaid: "4000",
    servedOn: "2026-12-10",
    notes: "",
    ...over,
  });
  if (!result.success) throw new Error(JSON.stringify(result.error.flatten().fieldErrors));
  return result.data;
};

const sent: ConfirmationParams[] = [];
const sender = async (params: ConfirmationParams) => {
  sent.push(params);
};
const failing = async () => {
  throw new Error("fournisseur indisponible");
};

try {
  await prisma.$transaction(
    async (tx) => {
      await applyWhatsappMigration(tx);
      // nextval() n'est pas annulé par un rollback : on met la vraie séquence de côté (DDL annulé
      // avec la transaction) et on travaille sur une séquence temporaire, pour ne brûler aucun vrai numéro.
      await tx.$executeRawUnsafe("ALTER SEQUENCE receipt_number_seq RENAME TO receipt_number_seq_real");
      await tx.$executeRawUnsafe("CREATE SEQUENCE receipt_number_seq START WITH 900001");

      // 1. Enregistrement par l'assistant A
      const made = await registerClient(assistantA, parse(), {}, tx);
      ok("assistant A : fiche enregistrée", () => assert.equal(made.ok, true));
      if (!made.ok) throw new Error("enregistrement refusé");
      const idA = made.client.id;
      ok("auteur et libellé conservés", () => {
        assert.equal(made.client.createdById, assistantA.id);
        assert.equal(made.client.createdByLabel, assistantA.email);
        assert.equal(made.client.emailSendCount, 0);
        assert.equal(made.client.receiptNumber, null);
      });
      const detail = await getClient(assistantA, idA, tx);
      ok("événement « CREE » écrit avec l'auteur", () => {
        assert.equal(detail?.events.length, 1);
        assert.equal(detail?.events[0].type, "CREE");
        assert.equal(detail?.events[0].actorLabel, assistantA.email);
      });

      // 2. Doublon de téléphone
      const dup = await registerClient(assistantA, parse({ firstName: "Awa bis" }), {}, tx);
      ok("même téléphone : doublon signalé, rien d'écrit", () => {
        assert.equal(dup.ok, false);
        assert.equal(!dup.ok && dup.code === "duplicate" && dup.duplicates.length, 1);
      });
      const forced = await registerClient(assistantA, parse({ serviceName: "Installation d'Office" }), { allowDuplicate: true }, tx);
      ok("doublon accepté sur confirmation (deuxième service)", () => assert.equal(forced.ok, true));

      // 3. Cloisonnement : l'assistant B ne voit RIEN de l'assistant A
      assert.equal(await getClient(assistantB, idA, tx), null);
      passed += 1;
      console.log("OK   assistant B : getClient(fiche de A) = null");
      assert.equal((await listClients(assistantB, { state: "all" }, tx)).length, 0);
      passed += 1;
      console.log("OK   assistant B : sa liste est vide");
      const crossUpdate = await updateClient(assistantB, idA, parse({ firstName: "Pirate" }), tx);
      ok("assistant B : modifier la fiche de A refusé", () =>
        assert.equal(!crossUpdate.ok && crossUpdate.code, "not_found"));
      const crossArchive = await setArchived(assistantB, idA, true, "test", tx);
      ok("assistant B : archiver la fiche de A refusé", () =>
        assert.equal(!crossArchive.ok && crossArchive.code, "not_found"));
      const crossDelete = await deleteClient(assistantB, idA, tx);
      ok("assistant B : supprimer refusé", () => assert.equal(crossDelete.ok, false));
      const crossContact = await noteContact(assistantB, idA, "WhatsApp", tx);
      ok("assistant B : noter un contact refusé", () =>
        assert.equal(!crossContact.ok && crossContact.code, "not_found"));
      await setEmailsEnabled(true, admin.email ?? null, tx);
      const crossMail = await sendConfirmationEmail(assistantB, idA, sender, tx, NOW);
      ok("assistant B : e-mail sur la fiche de A refusé, rien envoyé", () => {
        assert.equal(!crossMail.ok && crossMail.code, "not_found");
        assert.equal(sent.length, 0);
      });
      await setEmailsEnabled(false, admin.email ?? null, tx);

      // 4. L'assistant B enregistre sa propre fiche ; l'administrateur voit tout
      const madeB = await registerClient(assistantB, parse({ phone: "+225 0712345678", firstName: "Moussa", email: "" }), {}, tx);
      if (!madeB.ok) throw new Error("fiche B refusée");
      const all = await listClients(admin, {}, tx);
      ok("administrateur : voit les fiches de A et de B", () => {
        const labels = new Set(all.map((c) => c.createdByLabel));
        assert.ok(labels.has(assistantA.email!) && labels.has(assistantB.email!));
        assert.equal(all.length, 3);
      });
      assert.equal((await listClients(admin, { assistantId: assistantB.id }, tx)).length, 1);
      passed += 1;
      console.log("OK   administrateur : filtre par assistant (1 fiche de B)");
      assert.equal((await listClients(assistantA, { assistantId: assistantB.id }, tx)).length, 2);
      passed += 1;
      console.log("OK   assistant A : le filtre « assistant » est ignoré (ses 2 fiches seulement)");
      assert.equal((await listClients(admin, { q: "0712345678" }, tx)).length, 1);
      assert.equal((await listClients(admin, { q: "moussa" }, tx)).length, 1);
      assert.equal((await listClients(admin, { q: "22670123456" }, tx)).length, 2);
      passed += 1;
      console.log("OK   recherche : prénom, numéro local et chiffres collés");
      assert.equal((await listClients(admin, { service: "Installation d'Office" }, tx)).length, 1);
      assert.equal((await listClients(admin, { days: 1 }, tx)).length, 3);
      passed += 1;
      console.log("OK   filtres service et période");
      const authors = await listAuthors(tx);
      ok("auteurs : A en a 2, B en a 1", () => {
        assert.equal(authors.find((a) => a.id === assistantA.id)?.count, 2);
        assert.equal(authors.find((a) => a.id === assistantB.id)?.count, 1);
      });
      const counts = await countByAuthor(new Date(NOW.getTime() - 40 * 86_400_000), tx);
      ok("décompte par auteur (tableau de bord)", () => assert.equal(counts.get(assistantA.id), 2));
      const services = await usedServices(assistantA, tx);
      ok("suggestions : services déjà saisis par A", () => assert.equal(services.length, 2));

      // 4bis. Le propriétaire voit l'activité de chaque assistant (écran Équipe et tableau de bord)
      await tx.profile.update({ where: { id: assistantA.id }, data: { role: "ASSISTANT" } });
      await tx.profile.update({ where: { id: assistantB.id }, data: { role: "ASSISTANT" } });
      const team = await getTeamOverview(new Date(), tx);
      const teamA = team.find((member) => member.id === assistantA.id);
      const teamB = team.find((member) => member.id === assistantB.id);
      ok("équipe : fiches, montant et décompte de l'assistant A", () => {
        assert.equal(teamA?.clients.summary.active, 2);
        assert.equal(teamA?.clients.summary.declaredAmount, 8000);
        assert.equal(teamA?.clients.summary.today, 2);
        assert.equal(teamA?.clients.recent.length, 2);
      });
      ok("équipe : l'assistant B ne voit pas les fiches de A (1 seule, la sienne)", () => {
        assert.equal(teamB?.clients.summary.active, 1);
        assert.equal(teamB?.clients.recent[0]?.createdById, assistantB.id);
      });
      ok("équipe : la dernière activité tient compte des fiches", () => assert.ok(teamA?.lastActivity));

      // 5. Modification
      const edited = await updateClient(assistantA, idA, parse({ serviceName: "Activation de Windows 10" }), tx);
      ok("modification enregistrée, champ nommé", () => {
        assert.equal(edited.ok, true);
        assert.deepEqual(edited.ok && edited.changed, ["service"]);
      });
      const unchanged = await updateClient(assistantA, idA, parse({ serviceName: "Activation de Windows 10" }), tx);
      const afterEdit = await getClient(assistantA, idA, tx);
      ok("rien changé : aucun événement en plus", () => {
        assert.equal(unchanged.ok && unchanged.changed.length, 0);
        assert.equal(afterEdit?.events.filter((e) => e.type === "MODIFIE").length, 1);
      });

      // 6. Contact : noté une fois, pas deux (double clic)
      // L'horodatage de l'événement vient de la base (heure réelle) : on simule l'heure autour d'elle.
      const real = new Date();
      const c1 = await noteContact(assistantA, idA, "WhatsApp", tx, real);
      const c2 = await noteContact(assistantA, idA, "WhatsApp", tx, new Date(real.getTime() + 60_000));
      const c3 = await noteContact(assistantA, idA, "Appel", tx, new Date(real.getTime() + 11 * 60_000));
      const contacts = (await getClient(assistantA, idA, tx))!.events.filter((e) => e.type === "CONTACTE");
      ok("contact : double clic ignoré, nouveau contact après 10 min", () => {
        assert.equal(c1.ok && c1.duplicate, false);
        assert.equal(c2.ok && c2.duplicate, true);
        assert.equal(c3.ok && c3.duplicate, false);
        assert.equal(contacts.length, 2);
      });

      // 7. E-mail de confirmation
      assert.equal(await getEmailsEnabled(tx), false);
      passed += 1;
      console.log("OK   interrupteur : éteint tant que le propriétaire ne l'a pas allumé");
      const off = await sendConfirmationEmail(assistantA, idA, sender, tx, NOW);
      ok("éteint : refus « disabled », rien envoyé", () => {
        assert.equal(!off.ok && off.code, "disabled");
        assert.equal(sent.length, 0);
      });
      await setEmailsEnabled(true, admin.email ?? null, tx);
      assert.equal(await getEmailsEnabled(tx), true);
      const first = await sendConfirmationEmail(assistantA, idA, sender, tx, NOW);
      ok("allumé : premier envoi, compteur et événement", () => {
        assert.equal(first.ok, true);
        assert.equal(sent.length, 1);
        assert.equal(sent[0].to, "awa@exemple.com");
        assert.equal(first.ok && first.client.emailSendCount, 1);
      });
      const tooSoon = await sendConfirmationEmail(assistantA, idA, sender, tx, new Date(NOW.getTime() + 30_000));
      ok("30 s plus tard : refus « too_soon »", () => {
        assert.equal(!tooSoon.ok && tooSoon.code, "too_soon");
        assert.equal(sent.length, 1);
      });
      const second = await sendConfirmationEmail(assistantA, idA, sender, tx, new Date(NOW.getTime() + 61_000));
      const third = await sendConfirmationEmail(assistantA, idA, sender, tx, new Date(NOW.getTime() + 130_000));
      const fourth = await sendConfirmationEmail(assistantA, idA, sender, tx, new Date(NOW.getTime() + 200_000));
      ok("2e et 3e envois partent, le 4e est refusé (limite)", () => {
        assert.equal(second.ok && third.ok, true);
        assert.equal(!fourth.ok && fourth.code, "limit");
        assert.equal(sent.length, 3);
      });

      // un envoi qui échoue ne consomme pas le quota
      const b = await sendConfirmationEmail(assistantB, madeB.client.id, sender, tx, NOW);
      ok("sans e-mail : refus « no_email »", () => assert.equal(!b.ok && b.code, "no_email"));
      const withMail = await registerClient(assistantA, parse({ phone: "+226 70999999", firstName: "Fanta" }), {}, tx);
      if (!withMail.ok) throw new Error("fiche refusée");
      const failed = await sendConfirmationEmail(assistantA, withMail.client.id, failing, tx, NOW);
      const afterFail = await getClient(assistantA, withMail.client.id, tx);
      ok("envoi en échec : message clair, quota intact, aucun événement d'envoi", () => {
        assert.equal(!failed.ok && failed.code, "error");
        assert.equal(afterFail?.client.emailSendCount, 0);
        assert.equal(afterFail?.client.emailSentAt, null);
        assert.equal(afterFail?.events.some((e) => e.type === "EMAIL_ENVOYE"), false);
      });
      // deux clics simultanés = un seul e-mail
      const before = sent.length;
      const [r1, r2] = await Promise.all([
        sendConfirmationEmail(assistantA, withMail.client.id, sender, tx, NOW),
        sendConfirmationEmail(assistantA, withMail.client.id, sender, tx, NOW),
      ]);
      ok("deux clics simultanés : un seul e-mail part", () => {
        assert.equal([r1, r2].filter((r) => r.ok).length, 1);
        assert.equal(sent.length - before, 1);
      });
      // changer l'e-mail remet l'état d'envoi à zéro
      const changedMail = await updateClient(assistantA, withMail.client.id, parse({ phone: "+226 70999999", firstName: "Fanta", email: "fanta@exemple.com" }), tx);
      ok("changement d'e-mail : compteur remis à zéro", () =>
        assert.equal(changedMail.ok && changedMail.client.emailSendCount, 0));

      // 8. Archivage
      const noReason = await setArchived(assistantA, idA, true, "  ", tx, NOW);
      ok("archiver sans motif : refusé", () => assert.equal(!noReason.ok && noReason.code, "invalid"));
      const archived = await setArchived(assistantA, idA, true, "Doublon saisi par erreur", tx, NOW);
      ok("archivage avec motif", () => assert.equal(archived.ok && archived.client.archivedAt?.getTime(), NOW.getTime()));
      assert.equal((await listClients(assistantA, {}, tx)).some((c) => c.id === idA), false);
      assert.equal((await listClients(assistantA, { state: "archived" }, tx)).some((c) => c.id === idA), true);
      assert.equal((await listClients(admin, { state: "all" }, tx)).some((c) => c.id === idA), true);
      passed += 1;
      console.log("OK   fiche archivée : cachée de la liste, visible en « archivées » et « toutes »");
      const editArchived = await updateClient(assistantA, idA, parse(), tx);
      ok("modifier une fiche archivée : refusé", () => assert.equal(!editArchived.ok && editArchived.code, "refused"));
      const mailArchived = await sendConfirmationEmail(assistantA, idA, sender, tx, new Date(NOW.getTime() + 999_999));
      ok("e-mail sur fiche archivée : refusé", () => assert.equal(!mailArchived.ok && mailArchived.code, "archived"));
      const restored = await setArchived(assistantA, idA, false, "", tx);
      ok("rétablissement", () => assert.equal(restored.ok && restored.client.archivedAt, null));

      // 8ter. Fenêtre de correction de 24 h (horloge injectée : on avance le temps sans attendre)
      const timed = await registerClient(assistantA, parse({ phone: "+226 70424242", firstName: "Verrou" }), {}, tx);
      if (!timed.ok) throw new Error("fiche de la fenêtre de 24 h refusée");
      const timedId = timed.client.id;
      const H = 3_600_000;
      const later = (ms: number) => new Date(timed.client.createdAt.getTime() + ms);
      const same = { phone: "+226 70424242", firstName: "Verrou" };
      const early = await updateClient(assistantA, timedId, parse({ ...same, notes: "corrigé à 23 h 59" }), tx, later(24 * H - 60_000));
      ok("24 h : à 23 h 59, l'assistant peut encore corriger", () => assert.equal(early.ok, true));
      const tooLate = await updateClient(assistantA, timedId, parse({ ...same, notes: "trop tard" }), tx, later(24 * H + 60_000));
      ok("24 h : à 24 h 01, la modification est refusée (locked) avec une explication", () => {
        assert.equal(!tooLate.ok && tooLate.code, "locked");
        assert.match(!tooLate.ok ? tooLate.message : "", /24 h/);
      });
      const lateArchive = await setArchived(assistantA, timedId, true, "trop tard", tx, later(25 * H));
      ok("24 h : l'archivage est refusé aussi", () => assert.equal(!lateArchive.ok && lateArchive.code, "locked"));
      const afterRefusal = await getClient(admin, timedId, tx);
      ok("24 h : la fiche refusée n'a pas bougé (ni note, ni archivage)", () => {
        assert.equal(afterRefusal?.client.notes, "corrigé à 23 h 59");
        assert.equal(afterRefusal?.client.archivedAt, null);
      });
      const lateContact = await noteContact(assistantA, timedId, "WhatsApp", tx, later(26 * H));
      ok("24 h : noter un contact reste possible (journal, pas une modification)", () => assert.equal(lateContact.ok, true));
      const otherLate = await updateClient(assistantB, timedId, parse({ ...same, notes: "pirate" }), tx, later(H));
      ok("24 h : l'assistant B ne peut jamais modifier la fiche de A, même dans la fenêtre", () => assert.equal(!otherLate.ok && otherLate.code, "not_found"));
      const adminLate = await updateClient(admin, timedId, parse({ ...same, notes: "corrigé par le propriétaire" }), tx, later(30 * 24 * H));
      ok("24 h : 30 jours plus tard, le propriétaire corrige toujours", () => assert.equal(adminLate.ok, true));
      const adminArchive = await setArchived(admin, timedId, true, "contrôle du propriétaire", tx, later(30 * 24 * H));
      ok("24 h : le propriétaire archive toujours", () => assert.equal(adminArchive.ok, true));

      // 8bis. Reçus
      const rc = await registerClient(assistantA, parse({ phone: "+226 70555555", firstName: "Rasmata", email: "rasmata@exemple.com" }), {}, tx);
      if (!rc.ok) throw new Error("fiche reçu refusée");
      const rcId = rc.client.id;
      const noAmount = await registerClient(assistantA, parse({ phone: "+226 70666666", firstName: "Sans montant", amountPaid: "", email: "" }), {}, tx);
      if (!noAmount.ok) throw new Error("fiche sans montant refusée");
      const refusedNoAmount = await issueReceipt(assistantA, noAmount.client.id, {}, tx);
      ok("sans montant : reçu refusé avec une explication", () => {
        assert.equal(!refusedNoAmount.ok && refusedNoAmount.code, "refused");
        assert.match(!refusedNoAmount.ok ? refusedNoAmount.message : "", /montant/);
      });
      const crossReceipt = await issueReceipt(assistantB, rcId, {}, tx);
      ok("assistant B : reçu de la fiche de A refusé (introuvable)", () =>
        assert.equal(!crossReceipt.ok && crossReceipt.code, "not_found"));

      const rec1 = await issueReceipt(assistantA, rcId, {}, tx);
      if (!rec1.ok) throw new Error(`premier reçu refusé : ${rec1.code} — ${rec1.message}`);
      ok("premier reçu : numéro REC-2026-900001, montant et service", () => {
        assert.equal(rec1.ok && rec1.created, true);
        assert.equal(rec1.ok && rec1.data.number, "REC-2026-900001");
        assert.equal(rec1.ok && rec1.data.total, 4000);
        assert.equal(rec1.ok && rec1.data.lines[0].label, "Activation de Windows 11");
      });
      const rec2 = await issueReceipt(assistantA, rcId, {}, tx);
      const evAfter = (await getClient(assistantA, rcId, tx))!.events.filter((e) => e.type === "RECU_EMIS");
      ok("2e appel : même numéro, pas de 2e événement", () => {
        assert.equal(rec2.ok && rec2.data.number, "REC-2026-900001");
        assert.equal(rec2.ok && rec2.created, false);
        assert.equal(evAfter.length, 1);
      });
      const pdf = await generateReceiptPdf(rec1.ok ? rec1.data : (undefined as never));
      ok("le PDF généré est valide", () => assert.equal(pdf.subarray(0, 4).toString("latin1"), "%PDF"));

      // deux demandes simultanées sur une même fiche = un seul numéro
      const rc2 = await registerClient(assistantA, parse({ phone: "+226 70777777", firstName: "Parallèle", email: "" }), {}, tx);
      if (!rc2.ok) throw new Error("fiche refusée");
      const [p1x, p2x] = await Promise.all([issueReceipt(assistantA, rc2.client.id, {}, tx), issueReceipt(assistantA, rc2.client.id, {}, tx)]);
      const evPar = (await getClient(assistantA, rc2.client.id, tx))!.events.filter((e) => e.type === "RECU_EMIS");
      ok("deux demandes simultanées : un seul numéro, un seul événement", () => {
        assert.equal(p1x.ok && p2x.ok && p1x.data.number === p2x.data.number, true);
        assert.equal(p1x.ok && p1x.data.number, "REC-2026-900002");
        assert.equal(evPar.length, 1);
      });
      const clash = await tx.order.count({ where: { receiptNumber: { in: ["REC-2026-900001", "REC-2026-900002"] } } });
      ok("aucun numéro partagé avec un reçu de commande", () => assert.equal(clash, 0));

      // le reçu verrouille montant, date et service, pas le reste
      const lockedAmount = await updateClient(assistantA, rcId, parse({ phone: "+226 70555555", firstName: "Rasmata", email: "rasmata@exemple.com", amountPaid: "9999" }), tx);
      ok("après reçu : changer le montant est refusé", () => {
        assert.equal(!lockedAmount.ok && lockedAmount.code, "locked");
        assert.match(!lockedAmount.ok ? lockedAmount.message : "", /REC-2026-900001/);
      });
      const okEdit = await updateClient(assistantA, rcId, parse({ phone: "+226 70555555", firstName: "Rasmata", lastName: "Sawadogo", email: "rasmata@exemple.com" }), tx);
      ok("après reçu : corriger le nom reste permis", () => assert.equal(okEdit.ok, true));

      // envoi du reçu par e-mail
      const receiptsSent: { to: string; receiptNumber: string; pdfHead: string }[] = [];
      const rSender = async (p: { to: string; receiptNumber: string; pdf: Buffer }) => {
        receiptsSent.push({ to: p.to, receiptNumber: p.receiptNumber, pdfHead: p.pdf.subarray(0, 4).toString("latin1") });
      };
      const rFail = async () => { throw new Error("fournisseur indisponible"); };
      const deps = (send: typeof rSender | typeof rFail) => ({ toPdf: generateReceiptPdf, send: send as never });
      await setEmailsEnabled(false, admin.email ?? null, tx);
      const offReceipt = await sendReceiptEmail(assistantA, rcId, deps(rSender), tx, NOW);
      ok("interrupteur éteint : reçu par e-mail refusé", () => {
        assert.equal(!offReceipt.ok && offReceipt.code, "disabled");
        assert.equal(receiptsSent.length, 0);
      });
      await setEmailsEnabled(true, admin.email ?? null, tx);
      const sentOnce = await sendReceiptEmail(assistantA, rcId, deps(rSender), tx, NOW);
      ok("allumé : reçu envoyé avec son PDF", () => {
        assert.equal(sentOnce.ok, true);
        assert.equal(receiptsSent[0]?.to, "rasmata@exemple.com");
        assert.equal(receiptsSent[0]?.receiptNumber, "REC-2026-900001");
        assert.equal(receiptsSent[0]?.pdfHead, "%PDF");
      });
      const soon = await sendReceiptEmail(assistantA, rcId, deps(rSender), tx, new Date(NOW.getTime() + 20_000));
      await sendReceiptEmail(assistantA, rcId, deps(rSender), tx, new Date(NOW.getTime() + 90_000));
      await sendReceiptEmail(assistantA, rcId, deps(rSender), tx, new Date(NOW.getTime() + 200_000));
      const over = await sendReceiptEmail(assistantA, rcId, deps(rSender), tx, new Date(NOW.getTime() + 400_000));
      ok("reçu : 1 par minute, 3 au plus", () => {
        assert.equal(!soon.ok && soon.code, "too_soon");
        assert.equal(!over.ok && over.code, "limit");
        assert.equal(receiptsSent.length, 3);
      });
      // le compteur du reçu est indépendant de celui de la confirmation
      const confAfter = (await getClient(assistantA, rcId, tx))!.client;
      ok("compteurs séparés : confirmation intacte, reçu à 3", () => {
        assert.equal(confAfter.emailSendCount, 0);
        assert.equal(confAfter.receiptEmailCount, 3);
      });
      const noMailReceipt = await sendReceiptEmail(assistantA, noAmount.client.id, deps(rSender), tx, NOW);
      ok("fiche sans montant : pas de reçu par e-mail", () => assert.equal(noMailReceipt.ok, false));
      const noEmailClient = await registerClient(assistantA, parse({ phone: "+226 70888888", firstName: "Sans mail", email: "" }), {}, tx);
      if (!noEmailClient.ok) throw new Error("fiche refusée");
      const noMailAddr = await sendReceiptEmail(assistantA, noEmailClient.client.id, deps(rSender), tx, NOW);
      ok("fiche sans e-mail : refus « no_email »", () => assert.equal(!noMailAddr.ok && noMailAddr.code, "no_email"));
      const failClient = await registerClient(assistantA, parse({ phone: "+226 70999000", firstName: "Échec", email: "echec@exemple.com" }), {}, tx);
      if (!failClient.ok) throw new Error("fiche refusée");
      const rFailed = await sendReceiptEmail(assistantA, failClient.client.id, deps(rFail), tx, NOW);
      const afterRFail = (await getClient(assistantA, failClient.client.id, tx))!;
      ok("envoi du reçu en échec : quota intact, aucun événement d'envoi", () => {
        assert.equal(!rFailed.ok && rFailed.code, "error");
        assert.equal(afterRFail.client.receiptEmailCount, 0);
        assert.equal(afterRFail.events.some((e) => e.type === "RECU_ENVOYE"), false);
      });
      const archivedReceipt = await setArchived(assistantA, rcId, true, "test", tx, NOW);
      const issueArchived = await issueReceipt(assistantA, rcId, {}, tx);
      ok("fiche archivée : plus de reçu", () => {
        assert.equal(archivedReceipt.ok, true);
        assert.equal(!issueArchived.ok && issueArchived.code, "refused");
      });
      await setArchived(assistantA, rcId, false, "", tx);

      // 9. Suppression : administrateur seulement, historique emporté
      const del = await deleteClient(admin, idA, tx);
      ok("administrateur : suppression définitive", () => assert.equal(del.ok, true));
      const events = await tx.whatsappClientEvent.count({ where: { clientId: idA } });
      ok("l'historique de la fiche supprimée disparaît avec elle", () => assert.equal(events, 0));

      throw new Rollback();
    },
    { timeout: 120_000, maxWait: 30_000 },
  );
} catch (error) {
  if (!(error instanceof Rollback)) {
    console.error(error);
    process.exitCode = 1;
  }
}

const left = await prisma.$queryRaw<{ n: number }[]>`
  select count(*)::int n from information_schema.tables where table_name like 'whatsapp_%'`;
console.log(`\nTables « whatsapp_* » restantes après annulation : ${left[0].n}`);
console.log(`${passed} contrôles réussis`);
await prisma.$disconnect();
