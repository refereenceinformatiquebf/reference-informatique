/**
 * Bout en bout de la disponibilité contre la VRAIE base, dans une transaction ANNULÉE : aucune absence
 * conservée, aucun e-mail envoyé. Vérifie l'enregistrement, le cloisonnement entre assistants, le
 * retour anticipé, l'annulation et ce que voit le propriétaire.
 *
 *   node --env-file=.env --conditions=react-server --import tsx scripts/e2e/disponibilite.e2e.mts
 */
import assert from "node:assert/strict";
import { prisma } from "../../lib/prisma/client";
import { applyWhatsappMigration } from "./whatsapp-migration";
import {
  declareAbsence,
  listAbsences,
  markNotified,
  pauseAssistant,
  resumeAssistant,
  stopAbsence,
} from "../../lib/availability/server";
import { OPEN_END, absentUntil, addDays, dayOf } from "../../lib/availability/rules";
import { getTeamOverview } from "../../lib/team/queries";

class Rollback extends Error {}

let passed = 0;
function ok(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`OK   ${name}`);
}

const profiles = await prisma.profile.findMany({
  where: { role: "CLIENT", email: { not: null } },
  take: 2,
  orderBy: { createdAt: "asc" },
  select: { id: true },
});
if (profiles.length < 2) throw new Error("Il faut deux profils clients pour le test.");
const [A, B] = profiles;
const now = new Date();
const today = dayOf(now);

try {
  await prisma.$transaction(
    async (tx) => {
      console.log(`Migration : ${await applyWhatsappMigration(tx)}`);

      const first = await declareAbsence(A.id, { start: today, end: today, reason: "Essai" }, now, tx);
      ok("absence d'aujourd'hui enregistrée, dates relues à l'identique", () => {
        assert.ok(first.ok);
        assert.equal(first.absence.start, today);
        assert.equal(first.absence.end, today);
        assert.equal(first.absence.reason, "Essai");
        assert.equal(first.absence.cancelledAt, null);
      });

      const overlap = await declareAbsence(A.id, { start: today, end: addDays(today, 3), reason: null }, now, tx);
      ok("chevauchement refusé", () => assert.equal(overlap.ok, false));

      const later = await declareAbsence(A.id, { start: addDays(today, 10), end: addDays(today, 12), reason: null }, now, tx);
      ok("absence future enregistrée", () => assert.ok(later.ok));
      if (!first.ok || !later.ok) throw new Error("déclaration impossible");

      const past = await declareAbsence(A.id, { start: addDays(today, -1), end: today, reason: null }, now, tx);
      ok("jour passé refusé", () => assert.equal(past.ok, false));

      const mine = await listAbsences([A.id], tx);
      const theirs = await listAbsences([B.id], tx);
      ok("chacun ne lit que les siennes", () => {
        assert.equal(mine.length, 2);
        assert.equal(theirs.length, 0);
        assert.equal(absentUntil(mine, today), today);
      });

      const intrusion = await stopAbsence(B.id, first.absence.id, now, tx);
      ok("un autre assistant ne peut pas y toucher", () => {
        assert.deepEqual(intrusion, { ok: false, message: "Cette absence est introuvable." });
      });

      await markNotified(first.absence.id, "start", tx);
      const noted = (await listAbsences([A.id], tx)).find((a) => a.id === first.absence.id);
      ok("la date de l'avis est relue", () => assert.ok(noted?.startNotifiedAt));

      await tx.profile.update({ where: { id: A.id }, data: { role: "ASSISTANT" } });
      const team = await getTeamOverview(now, tx);
      ok("le propriétaire voit les absences dans l'écran Équipe", () => {
        assert.equal(team.find((m) => m.id === A.id)?.absences?.length, 2);
      });

      const back = await stopAbsence(A.id, first.absence.id, now, tx);
      ok("« Je suis de retour » : absence en cours arrêtée", () => {
        assert.ok(back.ok);
        assert.equal(back.was, "en_cours");
      });
      const after = await listAbsences([A.id], tx);
      ok("disponible de nouveau, sans second avis à venir", () => {
        assert.equal(absentUntil(after, today), null);
        assert.ok(after.find((a) => a.id === first.absence.id)?.endNotifiedAt);
      });

      const again = await stopAbsence(A.id, first.absence.id, now, tx);
      ok("deuxième clic sans effet", () => assert.equal(again.ok, false));

      const cancelled = await stopAbsence(A.id, later.absence.id, now, tx);
      ok("annulation d'une absence future", () => {
        assert.ok(cancelled.ok);
        assert.equal(cancelled.was, "a_venir");
      });
      const redo = await declareAbsence(A.id, { start: addDays(today, 10), end: addDays(today, 12), reason: null }, now, tx);
      ok("après annulation, on peut redéclarer les mêmes jours", () => assert.ok(redo.ok));

      // Pause décidée par le propriétaire.
      const pause = await pauseAssistant(B.id, { until: "", reason: "Essai" }, now, tx);
      ok("pause sans date de fin enregistrée", () => {
        assert.ok(pause.ok);
        assert.equal(pause.absence.byOwner, true);
        assert.equal(pause.absence.end, OPEN_END);
      });
      if (!pause.ok) throw new Error("pause impossible");
      const twice = await pauseAssistant(B.id, { until: "", reason: null }, now, tx);
      ok("pas deux pauses à la fois", () => assert.equal(twice.ok, false));
      const escape = await stopAbsence(B.id, pause.absence.id, now, tx);
      ok("l'assistant ne peut pas lever lui-même la pause", () => assert.equal(escape.ok, false));
      const stillPaused = await listAbsences([B.id], tx);
      ok("il reste en pause", () => assert.equal(absentUntil(stillPaused, addDays(today, 200)), OPEN_END));
      const resumed = await resumeAssistant(B.id, now, tx);
      ok("le propriétaire le réactive", () => assert.deepEqual(resumed, { ok: true }));
      const free = await listAbsences([B.id], tx);
      ok("il est de nouveau disponible", () => assert.equal(absentUntil(free, today), null));
      const nothing = await resumeAssistant(B.id, now, tx);
      ok("réactiver quelqu'un de disponible est refusé", () => assert.equal(nothing.ok, false));

      // En dernier : la base refuse elle-même une fin avant le début (la transaction est ensuite perdue).
      await assert.rejects(
        tx.assistantAbsence.create({
          data: { assistantId: A.id, startDate: new Date("2027-02-02"), endDate: new Date("2027-02-01") },
        }),
      );
      ok("la base refuse une fin avant le début", () => {});

      throw new Rollback();
    },
    { timeout: 180_000, maxWait: 30_000 },
  );
} catch (error) {
  if (!(error instanceof Rollback)) throw error;
}

console.log(`\n${passed} vérifications réussies. Rien n'a été enregistré.`);
await prisma.$disconnect();
