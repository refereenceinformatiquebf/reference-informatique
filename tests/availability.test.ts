/**
 * Disponibilité de l'assistant : les règles de dates, les mots des avis, et surtout une absence
 * ENTIÈRE rejouée jour après jour (qui reçoit quoi). Aucune base, aucun envoi. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import type { AssistantOrderRow } from "../lib/assistant/queries";
import { noticeCopy } from "../lib/availability/notice-copy";
import {
  announce,
  handBack,
  runFollowUpReport,
  type Assistant,
  type ReportPorts,
} from "../lib/availability/report-flow";
import {
  OPEN_END,
  absentUntil,
  checkPause,
  checkPeriod,
  dayOf,
  dueNotice,
  monthCells,
  ownerPaused,
  pastStatus,
  periodLabel,
  phaseOf,
  shiftMonth,
  splitByAvailability,
  untilLabel,
  type Absence,
} from "../lib/availability/rules";

const read = (file: string) =>
  readFileSync(path.join(__dirname, "..", file), "utf8");

const TODAY = "2026-12-10";
const at = (day: string, hour = 9) =>
  new Date(`${day}T${String(hour).padStart(2, "0")}:00:00Z`);

function absence(
  start: string,
  end: string,
  over: Partial<Absence> = {},
): Absence {
  return {
    id: `${start}_${end}`,
    assistantId: "alex",
    start,
    end,
    reason: null,
    byOwner: false,
    createdAt: at(TODAY),
    cancelledAt: null,
    startNotifiedAt: null,
    endNotifiedAt: null,
    ...over,
  };
}

describe("choisir une période", () => {
  const check = (start: string, end: string, existing: Absence[] = []) =>
    checkPeriod({ start, end }, existing, TODAY);

  it("une journée (dernier jour vide) ou plusieurs, à partir d'aujourd'hui", () => {
    assert.deepEqual(check(TODAY, ""), { ok: true, start: TODAY, end: TODAY });
    assert.equal(check("2026-12-12", "2026-12-20").ok, true);
  });

  it("refuse le passé, l'ordre inversé, une date impossible, plus de 90 jours, plus d'un an à l'avance", () => {
    for (const [start, end] of [
      ["2026-12-09", "2026-12-09"],
      ["2026-12-15", "2026-12-12"],
      ["2026-02-30", ""],
      ["", ""],
      ["2026-12-11", "n'importe quoi"],
      ["2026-12-11", "2027-04-11"],
      ["2028-01-05", ""],
    ]) {
      assert.equal(check(start, end).ok, false, `${start} → ${end}`);
    }
  });

  it("refuse deux absences qui se chevauchent, mais pas après une annulation", () => {
    const existing = [absence("2026-12-12", "2026-12-15")];
    assert.equal(check("2026-12-15", "2026-12-18", existing).ok, false);
    assert.equal(check("2026-12-16", "2026-12-18", existing).ok, true);
    const cancelled = [
      absence("2026-12-12", "2026-12-15", { cancelledAt: at(TODAY) }),
    ];
    assert.equal(check("2026-12-12", "2026-12-15", cancelled).ok, true);
  });

  it("écrit la période en français", () => {
    assert.equal(
      periodLabel("2026-12-12", "2026-12-12"),
      "le 12 décembre 2026",
    );
    assert.equal(
      periodLabel("2026-12-12", "2026-12-15"),
      "du 12 au 15 décembre 2026",
    );
    assert.equal(
      periodLabel("2026-11-30", "2026-12-02"),
      "du 30 novembre au 2 décembre 2026",
    );
    assert.equal(
      periodLabel("2026-12-30", "2027-01-02"),
      "du 30 décembre 2026 au 2 janvier 2027",
    );
  });

  it("le calendrier commence le lundi", () => {
    // Le 1er décembre 2026 est un mardi : une case vide avant lui.
    const cells = monthCells("2026-12");
    assert.deepEqual(cells.slice(0, 2), [null, "2026-12-01"]);
    assert.equal(cells.filter(Boolean).length, 31);
    assert.equal(shiftMonth("2026-12", 1), "2027-01");
    assert.equal(shiftMonth("2026-01", -1), "2025-12");
  });
});

describe("où en est une absence", () => {
  it("à venir, en cours (premier et dernier jour compris), terminée", () => {
    const a = absence("2026-12-12", "2026-12-14");
    assert.equal(phaseOf(a, "2026-12-11"), "a_venir");
    assert.equal(phaseOf(a, "2026-12-12"), "en_cours");
    assert.equal(phaseOf(a, "2026-12-14"), "en_cours");
    assert.equal(phaseOf(a, "2026-12-15"), "terminee");
  });

  it("annulée avant ou le premier jour ; écourtée ensuite", () => {
    const before = absence("2026-12-12", "2026-12-14", {
      cancelledAt: at("2026-12-11"),
    });
    assert.equal(phaseOf(before, "2026-12-12"), "annulee");
    assert.equal(pastStatus(before, "2026-12-12"), "Annulée");
    const early = absence("2026-12-12", "2026-12-14", {
      cancelledAt: at("2026-12-13"),
    });
    assert.equal(phaseOf(early, "2026-12-13"), "terminee");
    assert.equal(pastStatus(early, "2026-12-13"), "Retour le 13 décembre 2026");
  });

  it("deux périodes qui se suivent n'en font qu'une : pas de faux retour entre les deux", () => {
    const first = absence("2026-12-10", "2026-12-11");
    const second = absence("2026-12-12", "2026-12-13");
    assert.equal(absentUntil([first, second], "2026-12-10"), "2026-12-13");
    assert.equal(absentUntil([first, second], "2026-12-14"), null);
    assert.equal(dueNotice(first, [first, second], "2026-12-12"), "silent_end");
    assert.equal(dueNotice(first, [first], "2026-12-12"), "end");
  });

  it("un seul assistant absent parmi deux : l'autre reçoit toujours", () => {
    const split = splitByAvailability(
      [{ id: "alex" }, { id: "autre" }],
      [absence(TODAY, TODAY)],
      TODAY,
    );
    assert.deepEqual(
      split.available.map((a) => a.id),
      ["autre"],
    );
    assert.deepEqual(split.absent, [{ id: "alex", until: TODAY }]);
  });
});

/* ------------------------------------------------------------ simulation */

const ALEX: Assistant = {
  id: "alex",
  name: "Alex KABORE",
  email: "alex@exemple.com",
};

type Mail = {
  to: "assistant" | "owner-report" | "owner-notice";
  kind?: string;
  orders: string[];
  recipients?: string[];
};

/** Un petit monde en mémoire : des commandes, des absences, et la liste des e-mails partis. */
function world() {
  const absences: Absence[] = [];
  const orders: AssistantOrderRow[] = [];
  const reported = new Set<string>();
  const mails: Mail[] = [];
  const rowsSent: { clientEmail: string | null; adminUrl: string }[] = [];
  let ownerDown = false;

  const ports: ReportPorts = {
    siteUrl: "https://site.test",
    absences: async (ids) =>
      absences
        .filter((a) => ids.includes(a.assistantId))
        .map((a) => ({ ...a })),
    extraEmails: async () => ["alex2@exemple.com"],
    batch: async () => ({
      waiting: [...orders],
      fresh: orders.filter((o) => !reported.has(o.id)),
      recovered: 0,
      unverified: 0,
    }),
    markReported: async (ids) => ids.forEach((id) => reported.add(id)),
    markNotified: async (id, moment) => {
      const found = absences.find((a) => a.id === id);
      assert.ok(found);
      if (moment === "start") found.startNotifiedAt = new Date();
      else found.endNotifiedAt = new Date();
    },
    sendToAssistants: async (recipients, rows) => {
      rowsSent.push(...rows);
      mails.push({
        to: "assistant",
        orders: rows.map((r) => r.reference),
        recipients: recipients.map((r) => r.email),
      });
    },
    sendToOwner: async (rows) => {
      mails.push({ to: "owner-report", orders: rows.map((r) => r.reference) });
    },
    sendOwnerNotice: async (notice) => {
      if (ownerDown) throw new Error("messagerie en panne");
      mails.push({
        to: "owner-notice",
        kind: notice.kind,
        orders: notice.waiting.map((r) => r.reference),
      });
    },
  };

  return {
    ports,
    absences,
    rowsSent,
    newOrder(ref: string) {
      orders.push({
        id: ref,
        ref,
        clientName: `Client ${ref}`,
        phone: null,
        productName: "Pack",
        quantity: 1,
        amount: 4000,
        status: "EN_ATTENTE",
        createdAt: at("2026-12-10", 6),
        createdById: null,
        whatsappUrl: null,
        lastChase: null,
        canEmailReminder: true,
      });
    },
    breakOwnerMail(value: boolean) {
      ownerDown = value;
    },
    /** Les e-mails partis depuis le dernier appel. */
    take: () => mails.splice(0),
    async cron(day: string, hour: number, assistants = [ALEX]) {
      return runFollowUpReport(ports, assistants, at(day, hour));
    },
  };
}

const both = ["alex@exemple.com", "alex2@exemple.com"];

describe("une absence entière, jour après jour", () => {
  it("le propriétaire reçoit pendant l'absence, l'assistant avant et après", async () => {
    const w = world();

    w.newOrder("A1");
    await w.cron("2026-12-10", 9);
    assert.deepEqual(w.take(), [
      { to: "assistant", orders: ["A1"], recipients: both },
    ]);

    // Le 10, l'assistant annonce qu'il sera absent le 12 et le 13.
    const planned = absence("2026-12-12", "2026-12-13");
    w.absences.push(planned);
    await announce(w.ports, "declared", ALEX, planned, at("2026-12-10", 10));
    assert.deepEqual(w.take(), [
      { to: "owner-notice", kind: "declared", orders: [] },
    ]);

    // Le 11 il est encore là : rien ne change.
    w.newOrder("A2");
    await w.cron("2026-12-11", 9);
    assert.deepEqual(w.take(), [
      { to: "assistant", orders: ["A2"], recipients: both },
    ]);

    // Le 12 au matin : le propriétaire est prévenu, avec tout ce qui attend. Rien chez l'assistant.
    w.newOrder("A3");
    await w.cron("2026-12-12", 9);
    assert.deepEqual(w.take(), [
      { to: "owner-notice", kind: "started", orders: ["A1", "A2", "A3"] },
    ]);

    // Pendant l'absence, chaque nouvelle commande part chez le propriétaire, une seule fois.
    w.newOrder("A4");
    await w.cron("2026-12-12", 13);
    assert.deepEqual(w.take(), [{ to: "owner-report", orders: ["A4"] }]);
    await w.cron("2026-12-12", 19);
    assert.deepEqual(w.take(), []);
    w.newOrder("A5");
    await w.cron("2026-12-13", 19);
    assert.deepEqual(w.take(), [{ to: "owner-report", orders: ["A5"] }]);

    // Le 14 : retour. Le propriétaire le sait, l'assistant reçoit ce qui l'attend.
    await w.cron("2026-12-14", 9);
    assert.deepEqual(w.take(), [
      {
        to: "owner-notice",
        kind: "ended",
        orders: ["A1", "A2", "A3", "A4", "A5"],
      },
      {
        to: "assistant",
        orders: ["A1", "A2", "A3", "A4", "A5"],
        recipients: both,
      },
    ]);

    // Ensuite tout revient à la normale, sans nouvel avis.
    w.newOrder("A6");
    await w.cron("2026-12-14", 13);
    assert.deepEqual(w.take(), [
      { to: "assistant", orders: ["A6"], recipients: both },
    ]);
  });

  it("absence déclarée le jour même : le propriétaire reçoit tout de suite, sans doublon au passage suivant", async () => {
    const w = world();
    w.newOrder("B1");
    const today = absence(TODAY, TODAY);
    w.absences.push(today);
    await announce(w.ports, "declared", ALEX, today, at(TODAY, 10));
    assert.deepEqual(w.take(), [
      { to: "owner-notice", kind: "declared", orders: ["B1"] },
    ]);
    await w.cron(TODAY, 13);
    assert.deepEqual(w.take(), []);
    w.newOrder("B2");
    await w.cron(TODAY, 19);
    assert.deepEqual(w.take(), [{ to: "owner-report", orders: ["B2"] }]);
  });

  it("retour anticipé : les e-mails reviennent à l'assistant au passage suivant, sans second avis", async () => {
    const w = world();
    const long = absence(TODAY, "2026-12-20", { startNotifiedAt: at(TODAY) });
    w.absences.push(long);
    w.newOrder("C1");
    await w.cron("2026-12-11", 9);
    assert.deepEqual(w.take(), [{ to: "owner-report", orders: ["C1"] }]);
    long.cancelledAt = at("2026-12-11", 10);
    long.endNotifiedAt = at("2026-12-11", 10);
    w.newOrder("C2");
    await w.cron("2026-12-11", 13);
    assert.deepEqual(w.take(), [
      { to: "assistant", orders: ["C2"], recipients: both },
    ]);
  });

  it("si l'avis ne part pas, le rapport part quand même et l'avis est retenté", async () => {
    const w = world();
    w.absences.push(absence(TODAY, "2026-12-11"));
    w.newOrder("D1");
    w.breakOwnerMail(true);
    await w.cron(TODAY, 9);
    assert.deepEqual(w.take(), [{ to: "owner-report", orders: ["D1"] }]);
    assert.equal(w.absences[0].startNotifiedAt, null);
    w.breakOwnerMail(false);
    await w.cron(TODAY, 13);
    assert.equal(w.take()[0].kind, "started");
    assert.ok(w.absences[0].startNotifiedAt);
  });

  it("deux assistants, un seul absent : l'autre reçoit, pas le propriétaire", async () => {
    const w = world();
    const other = { id: "autre", name: "Awa", email: "awa@exemple.com" };
    w.absences.push(absence(TODAY, TODAY, { startNotifiedAt: at(TODAY) }));
    w.newOrder("E1");
    await w.cron(TODAY, 13, [ALEX, other]);
    const [mail] = w.take();
    assert.equal(mail.to, "assistant");
    assert.ok(mail.recipients?.includes("awa@exemple.com"));
    assert.ok(!mail.recipients?.includes("alex@exemple.com"));
  });

  it("l'assistant ne reçoit jamais l'e-mail d'un client, et ses liens restent dans son espace", async () => {
    const w = world();
    w.newOrder("F1");
    await w.cron(TODAY, 9);
    assert.ok(w.rowsSent.length > 0);
    for (const row of w.rowsSent) {
      assert.equal(row.clientEmail, null);
      assert.equal(row.adminUrl, "https://site.test/assistant/relances");
    }
  });
});

describe("la pause décidée par le propriétaire", () => {
  const pause = (end: string = OPEN_END) =>
    absence(TODAY, end, { byOwner: true });

  it("jusqu'à une date ou jusqu'à nouvel ordre, une seule à la fois", () => {
    assert.deepEqual(checkPause("", [], TODAY), {
      ok: true,
      start: TODAY,
      end: OPEN_END,
    });
    assert.equal(checkPause("2026-12-15", [], TODAY).ok, true);
    assert.equal(checkPause("2026-12-09", [], TODAY).ok, false);
    assert.equal(checkPause("bientôt", [], TODAY).ok, false);
    assert.equal(checkPause("", [pause()], TODAY).ok, false);
    // Une absence déclarée par l'assistant n'empêche pas de le mettre en pause plus longtemps.
    assert.equal(checkPause("", [absence(TODAY, TODAY)], TODAY).ok, true);
  });

  it("sans date de fin, elle ne se termine jamais seule", () => {
    assert.equal(absentUntil([pause()], "2027-06-01"), OPEN_END);
    assert.equal(ownerPaused([pause()], "2027-06-01"), true);
    assert.equal(dueNotice(pause(), [pause()], "2027-06-01"), null);
    assert.equal(untilLabel(OPEN_END), "jusqu'à nouvel ordre");
    assert.equal(periodLabel(TODAY, OPEN_END), "à partir du 10 décembre 2026");
  });

  it("mise en pause → le propriétaire reçoit ; réactivation → l'assistant reçoit", async () => {
    const w = world();
    w.newOrder("P1");
    const paused = pause();
    w.absences.push(paused);
    await announce(w.ports, "paused", ALEX, paused, at(TODAY, 10));
    assert.deepEqual(w.take(), [
      { to: "owner-notice", kind: "paused", orders: ["P1"] },
    ]);

    w.newOrder("P2");
    await w.cron("2026-12-20", 9);
    assert.deepEqual(w.take(), [{ to: "owner-report", orders: ["P2"] }]);

    paused.cancelledAt = at("2026-12-21", 8);
    paused.endNotifiedAt = at("2026-12-21", 8);
    await handBack(w.ports, ALEX, (await w.ports.batch()).waiting);
    assert.deepEqual(w.take(), [
      { to: "assistant", orders: ["P1", "P2"], recipients: both },
    ]);
    w.newOrder("P3");
    await w.cron("2026-12-21", 9);
    assert.deepEqual(w.take(), [
      { to: "assistant", orders: ["P3"], recipients: both },
    ]);
  });

  it("une pause avec date de fin se termine toute seule", async () => {
    const w = world();
    w.absences.push(
      absence(TODAY, "2026-12-11", {
        byOwner: true,
        startNotifiedAt: at(TODAY),
      }),
    );
    w.newOrder("Q1");
    await w.cron("2026-12-12", 9);
    assert.deepEqual(w.take(), [
      { to: "owner-notice", kind: "ended", orders: ["Q1"] },
      { to: "assistant", orders: ["Q1"], recipients: both },
    ]);
  });

  it("le résumé dit comment elle finit", () => {
    const open = noticeCopy({
      kind: "paused",
      assistantName: "Alex KABORE",
      absence: pause(),
      waiting: [],
    });
    assert.equal(open.subject, "Alex KABORE est en pause jusqu'à nouvel ordre");
    assert.match(open.paragraphs.join(" "), /jusqu'à ce que vous réactiviez/);
    assert.doesNotMatch(open.paragraphs.join(" "), /Invalid|9999|NaN/);
    const dated = noticeCopy({
      kind: "paused",
      assistantName: "Alex KABORE",
      absence: pause("2026-12-15"),
      waiting: [],
    });
    assert.match(dated.paragraphs.join(" "), /À partir du 16 décembre 2026/);
  });

  it("seul le propriétaire peut y mettre fin", () => {
    const server = read("lib/availability/server.ts");
    const stop = server.slice(
      server.indexOf("export async function stopAbsence"),
      server.indexOf("export async function pauseAssistant"),
    );
    assert.match(stop, /if \(absence\.byOwner\)/);
    const actions = read("lib/actions/admin/availability.ts")
      .split(/^export async function /m)
      .slice(1);
    assert.equal(actions.length, 2);
    for (const body of actions) {
      assert.match(body, /\{\n  const admin = await requireAdmin\(\);/);
      assert.match(body, /await audit\(/);
    }
  });
});

describe("les mots envoyés au propriétaire", () => {
  const notice = (kind: Parameters<typeof noticeCopy>[0]["kind"], a: Absence) =>
    noticeCopy({ kind, assistantName: "Alex KABORE", absence: a, waiting: [] });

  it("dit qui, quand, et que les relances arrivent chez lui puis repartent", () => {
    const copy = notice(
      "declared",
      absence("2026-12-12", "2026-12-15", { reason: "Voyage" }),
    );
    assert.equal(
      copy.subject,
      "Alex KABORE sera indisponible du 12 au 15 décembre 2026",
    );
    const text = copy.paragraphs.join(" ");
    assert.match(text, /4 jours/);
    assert.match(text, /Voyage/);
    assert.match(text, /c'est vous qui recevez/);
    assert.match(text, /À partir du 16 décembre 2026/);
    assert.equal(copy.showWaiting, false);
  });

  it("un objet clair pour chaque moment", () => {
    assert.equal(
      notice("declared", absence(TODAY, TODAY)).subject,
      "Alex KABORE est indisponible aujourd'hui",
    );
    assert.equal(
      notice("declared", absence(TODAY, "2026-12-12")).subject,
      "Alex KABORE est indisponible jusqu'au 12 décembre 2026",
    );
    assert.match(
      notice("started", absence(TODAY, TODAY)).subject,
      /à partir d'aujourd'hui/,
    );
    assert.match(
      notice("cancelled", absence(TODAY, TODAY)).subject,
      /a annulé/,
    );
    assert.match(
      notice("returned", absence(TODAY, TODAY)).subject,
      /est de retour/,
    );
    assert.match(notice("ended", absence(TODAY, TODAY)).subject, /de retour/);
  });
});

describe("sécurité et branchements (lecture du code)", () => {
  it("chaque action vérifie le rôle assistant en première ligne et journalise", () => {
    const source = read("lib/actions/assistant/availability.ts");
    const bodies = source.split(/^export async function /m).slice(1);
    assert.equal(bodies.length, 2);
    for (const body of bodies) {
      assert.match(body, /\{\n  const assistant = await requireAssistant\(\);/);
      assert.match(body, /await audit\(/);
    }
    // L'identifiant de l'assistant vient de la session, jamais du formulaire.
    assert.match(source, /declareAbsence\(assistant\.id,/);
    assert.match(source, /stopAbsence\(assistant\.id, id\)/);
    assert.doesNotMatch(source, /formData\.get\("assistantId"\)/);
  });

  it("la couche de données filtre l'écriture par assistant", () => {
    const server = read("lib/availability/server.ts");
    assert.match(server, /where: \{ id: absenceId, assistantId \}/);
    assert.match(
      server,
      /where: \{ id: absenceId, assistantId, cancelledAt: null \}/,
    );
  });

  it("la table est fermée à l'API publique", () => {
    const sql = read(
      "prisma/migrations/20261210180000_disponibilite_assistant/migration.sql",
    );
    assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
    assert.match(sql, /REVOKE ALL ON "assistant_absences" FROM anon/);
  });

  it("le passage automatique passe par ce circuit, et la page revérifie le rôle", () => {
    assert.match(
      read("lib/checkout/call-digest.ts"),
      /runFollowUpReport\(livePorts, assistants\)/,
    );
    assert.match(
      read("app/assistant/disponibilite/page.tsx"),
      /requireAssistantView\(\)/,
    );
  });

  it("dayOf suit l'heure du Burkina (UTC)", () => {
    assert.equal(dayOf(new Date("2026-12-10T23:59:00Z")), "2026-12-10");
    assert.equal(dayOf(new Date("2026-12-11T00:00:00Z")), "2026-12-11");
  });
});
