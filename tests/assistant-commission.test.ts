/**
 * Commission de l'assistant : taux et historique, arrondis, relevé mensuel, versements, solde,
 * cohérence avec le tableau de bord. Calculs purs, aucune base. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildAssistantDashboard } from "../lib/assistant/dashboard";
import {
  buildLines,
  buildStatement,
  commissionBetween,
  commissionOf,
  isCalendarDay,
  linesOfMonth,
  monthLabel,
  monthOf,
  parseMonth,
  parsePercent,
  rowForMonth,
  percentLabel,
  rateAt,
  selfValidatedTotals,
  upcomingCommission,
  validationNote,
  type CommissionClient,
  type CommissionOrder,
  type CommissionPayout,
  type RateStep,
} from "../lib/assistant/commission";

describe("ventes dont l'assistant a noté lui-même le paiement", () => {
  const order = (
    id: string,
    amount: number,
    validation?: CommissionOrder["validation"],
  ): CommissionOrder => ({
    id,
    amount,
    status: "PAYE",
    createdAt: new Date("2026-12-10T09:00:00Z"),
    paidAt: new Date("2026-12-10T10:00:00Z"),
    clientName: "Awa",
    productName: "Pack",
    validation,
  });
  const steps: RateStep[] = [{ effectiveFrom: "2026-01-01", rateBp: 4000 }];

  it("la marque suit la ligne ; les autres ventes n'en ont aucune", () => {
    const lines = buildLines(
      [
        order("aaaaaaaa-1", 10_000, {
          byThisAssistant: true,
          note: "Wave, réf. 4471",
        }),
        order("bbbbbbbb-2", 4_000),
        order("cccccccc-3", 5_000, null),
      ],
      [],
      steps,
    );
    const byRef = new Map(lines.map((l) => [l.ref, l]));
    assert.deepEqual(byRef.get("AAAAAAAA")?.validation, {
      byThisAssistant: true,
      note: "Wave, réf. 4471",
    });
    assert.equal("validation" in (byRef.get("BBBBBBBB") ?? {}), false);
    assert.equal("validation" in (byRef.get("CCCCCCCC") ?? {}), false);
  });

  it("le total ne compte que les ventes validées par CET assistant", () => {
    const lines = buildLines(
      [
        order("aaaaaaaa-1", 10_000, { byThisAssistant: true, note: null }),
        order("bbbbbbbb-2", 4_000, { byThisAssistant: true, note: "Espèces" }),
        order("cccccccc-3", 5_000, { byThisAssistant: false, note: "Wave" }),
        order("dddddddd-4", 7_000),
      ],
      [],
      steps,
    );
    assert.deepEqual(selfValidatedTotals(lines), { count: 2, amount: 14_000 });
    assert.deepEqual(selfValidatedTotals([]), { count: 0, amount: 0 });
  });

  it("le motif est affiché tel que l'assistant l'a écrit", () => {
    assert.equal(
      validationNote("Paiement confirmé par l'assistant : Wave, réf. 4471"),
      "Wave, réf. 4471",
    );
    assert.equal(validationNote("Orange Money"), "Orange Money");
    assert.equal(validationNote("Paiement confirmé par l'assistant : "), null);
    assert.equal(validationNote(null), null);
    assert.equal(validationNote(undefined), null);
  });
});

const at = (iso: string) => new Date(iso);
const NOW = at("2026-12-10T15:00:00Z");
const FORTY: RateStep[] = [{ effectiveFrom: "2026-01-01", rateBp: 4000 }];

const order = (over: Partial<CommissionOrder> = {}): CommissionOrder => ({
  id: "3f9a1c7b-1111-4222-8333-444455556666",
  amount: 4000,
  status: "PAYE",
  createdAt: at("2026-12-09T09:00:00Z"),
  paidAt: at("2026-12-09T10:00:00Z"),
  clientName: "Awa Ouédraogo",
  productName: "Pack Activation",
  ...over,
});
const fiche = (over: Partial<CommissionClient> = {}): CommissionClient => ({
  id: "7a2b9c1d-2222-4333-8444-555566667777",
  firstName: "Fatou",
  lastName: "Diallo",
  serviceName: "Activation de Windows 11",
  amountPaid: 3000,
  servedOn: at("2026-12-08T00:00:00Z"),
  archivedAt: null,
  ...over,
});
const payout = (over: Partial<CommissionPayout> = {}): CommissionPayout => ({
  id: "p1",
  amount: 1000,
  paidOn: at("2026-12-09T00:00:00Z"),
  method: "Espèces",
  note: null,
  voidedAt: null,
  voidReason: null,
  ...over,
});

describe("taux", () => {
  it("40 % se lit 4000 points de base ; étiquettes lisibles", () => {
    assert.equal(percentLabel(4000), "40 %");
    assert.equal(percentLabel(3750), "37,5 %");
    assert.equal(percentLabel(0), "0 %");
    assert.equal(percentLabel(10000), "100 %");
  });

  it("taux en vigueur à une date : la dernière étape commencée", () => {
    const steps: RateStep[] = [
      { effectiveFrom: "2026-01-01", rateBp: 4000 },
      { effectiveFrom: "2026-12-15", rateBp: 5000 },
      { effectiveFrom: "2026-06-01", rateBp: 4500 },
    ];
    assert.equal(rateAt(steps, "2025-12-31"), 0);
    assert.equal(rateAt(steps, "2026-01-01"), 4000);
    assert.equal(rateAt(steps, "2026-05-31"), 4000);
    assert.equal(rateAt(steps, "2026-06-01"), 4500);
    assert.equal(rateAt(steps, "2026-12-14"), 4500);
    assert.equal(rateAt(steps, "2026-12-15"), 5000);
    assert.equal(rateAt([], "2026-12-15"), 0);
  });

  it("saisie en pourcentage : virgule, point, symbole ; hors bornes refusé", () => {
    assert.equal(parsePercent("40"), 4000);
    assert.equal(parsePercent("40 %"), 4000);
    assert.equal(parsePercent("37,5"), 3750);
    assert.equal(parsePercent("37.55"), 3755);
    assert.equal(parsePercent("0"), 0);
    assert.equal(parsePercent("100"), 10000);
    for (const bad of ["", "abc", "-5", "101", "40,555", "4 0"])
      assert.equal(parsePercent(bad), null, bad);
  });
});

describe("commission par ligne", () => {
  it("40 % de 4000 = 1600 ; arrondi à l'entier le plus proche", () => {
    assert.equal(commissionOf(4000, 4000), 1600);
    assert.equal(commissionOf(3333, 4000), 1333);
    assert.equal(commissionOf(3337, 4000), 1335);
    assert.equal(commissionOf(1, 4000), 0);
    assert.equal(commissionOf(5, 5000), 3);
    assert.equal(commissionOf(0, 4000), 0);
  });

  it("une commande payée et une fiche avec montant donnent chacune leur ligne", () => {
    const lines = buildLines([order()], [fiche()], FORTY);
    assert.equal(lines.length, 2);
    assert.deepEqual(
      lines.map((l) => [l.kind, l.amount, l.commission]),
      [
        ["WHATSAPP", 3000, 1200],
        ["COMMANDE", 4000, 1600],
      ],
    );
    assert.equal(lines[0].date, "2026-12-08");
    assert.equal(lines[1].month, "2026-12");
    assert.match(lines[1].label, /Awa Ouédraogo — Pack Activation/);
  });

  it("exclut en attente, échouées, annulées, remboursées, fiches archivées ou sans montant", () => {
    const lines = buildLines(
      [
        order({ status: "EN_ATTENTE", paidAt: null }),
        order({ status: "ECHOUE", paidAt: null }),
        order({ status: "ANNULE", paidAt: null }),
        order({ status: "REMBOURSE" }),
        order({ amount: 0 }),
      ],
      [
        fiche({ archivedAt: at("2026-12-09T00:00:00Z") }),
        fiche({ amountPaid: null }),
        fiche({ amountPaid: 0 }),
      ],
      FORTY,
    );
    assert.equal(lines.length, 0);
  });

  it("une commande payée sans date de paiement est datée de sa création", () => {
    const [line] = buildLines(
      [order({ paidAt: null, createdAt: at("2026-11-30T20:00:00Z") })],
      [],
      FORTY,
    );
    assert.equal(line.date, "2026-11-30");
  });

  it("le taux d'une ligne est celui en vigueur à SA date : le passé n'est jamais réécrit", () => {
    const steps: RateStep[] = [
      { effectiveFrom: "2026-01-01", rateBp: 4000 },
      { effectiveFrom: "2026-12-10", rateBp: 5000 },
    ];
    const lines = buildLines(
      [
        order({ amount: 1000, paidAt: at("2026-12-09T10:00:00Z") }),
        order({
          id: "b".repeat(36),
          amount: 1000,
          paidAt: at("2026-12-10T10:00:00Z"),
        }),
      ],
      [],
      steps,
    );
    assert.deepEqual(
      lines.map((l) => [l.rateBp, l.commission]),
      [
        [4000, 400],
        [5000, 500],
      ],
    );
  });

  it("sans aucun taux défini : commission nulle (rien d'inventé)", () => {
    const [line] = buildLines([order()], [], []);
    assert.equal(line.rateBp, 0);
    assert.equal(line.commission, 0);
  });
});

describe("relevé mensuel", () => {
  const lines = buildLines(
    [
      order({ amount: 4000, paidAt: at("2026-10-15T10:00:00Z") }),
      order({
        id: "c".repeat(36),
        amount: 6000,
        paidAt: at("2026-12-05T10:00:00Z"),
      }),
    ],
    [fiche({ amountPaid: 5000, servedOn: at("2026-12-08T00:00:00Z") })],
    FORTY,
  );

  it("du premier mois d'activité au mois en cours, sans trou", () => {
    const statement = buildStatement(lines, [], NOW);
    assert.deepEqual(
      statement.months.map((m) => m.month),
      ["2026-10", "2026-11", "2026-12"],
    );
    assert.equal(statement.months[1].base, 0);
  });

  it("par mois : manuel, WhatsApp, base, commission", () => {
    const [oct, nov, dec] = buildStatement(lines, [], NOW).months;
    assert.deepEqual(
      [oct.manual, oct.whatsapp, oct.base, oct.commission],
      [4000, 0, 4000, 1600],
    );
    assert.deepEqual([nov.base, nov.commission], [0, 0]);
    assert.deepEqual(
      [dec.manual, dec.whatsapp, dec.base, dec.commission],
      [6000, 5000, 11000, 4400],
    );
  });

  it("totaux = somme des lignes ; la commission est exactement la somme des commissions de ligne", () => {
    const statement = buildStatement(lines, [], NOW);
    assert.equal(statement.totals.base, 15000);
    assert.equal(
      statement.totals.commission,
      lines.reduce((s, l) => s + l.commission, 0),
    );
    assert.equal(statement.totals.commission, 1600 + 2400 + 2000);
  });

  it("versements : comptés au mois de leur date, solde cumulé, les annulés ignorés", () => {
    const payouts = [
      payout({ id: "1", amount: 1600, paidOn: at("2026-10-20T00:00:00Z") }),
      payout({ id: "2", amount: 2000, paidOn: at("2026-12-09T00:00:00Z") }),
      payout({
        id: "3",
        amount: 9999,
        paidOn: at("2026-12-09T00:00:00Z"),
        voidedAt: at("2026-12-09T12:00:00Z"),
        voidReason: "Erreur de saisie",
      }),
    ];
    const statement = buildStatement(lines, payouts, NOW);
    const [oct, nov, dec] = statement.months;
    assert.deepEqual([oct.paid, oct.balance], [1600, 0]);
    assert.deepEqual([nov.paid, nov.balance], [0, 0]);
    assert.deepEqual([dec.paid, dec.balance], [2000, 2400]);
    assert.equal(statement.totals.paid, 3600);
    assert.equal(statement.totals.balance, 6000 - 3600);
  });

  it("avance déjà versée : solde négatif, jamais masqué", () => {
    const statement = buildStatement(
      lines,
      [payout({ amount: 10_000, paidOn: at("2026-12-09T00:00:00Z") })],
      NOW,
    );
    assert.equal(statement.totals.balance, 6000 - 10_000);
    assert.ok(statement.months.at(-1)!.balance < 0);
  });

  it("aucune activité : un seul mois (le courant), tout à zéro", () => {
    const statement = buildStatement([], [], NOW);
    assert.deepEqual(
      statement.months.map((m) => m.month),
      ["2026-12"],
    );
    assert.deepEqual(statement.totals, {
      manual: 0,
      whatsapp: 0,
      base: 0,
      commission: 0,
      paid: 0,
      balance: 0,
    });
  });

  it("versement sans activité avant : le relevé commence à ce mois", () => {
    const statement = buildStatement(
      [],
      [payout({ paidOn: at("2026-11-02T00:00:00Z") })],
      NOW,
    );
    assert.deepEqual(
      statement.months.map((m) => m.month),
      ["2026-11", "2026-12"],
    );
  });

  it("changement d'année : décembre puis janvier", () => {
    const statement = buildStatement(
      buildLines(
        [
          order({ paidAt: at("2026-12-31T10:00:00Z") }),
          order({ id: "d".repeat(36), paidAt: at("2027-02-01T10:00:00Z") }),
        ],
        [],
        FORTY,
      ),
      [],
      at("2027-02-15T00:00:00Z"),
    );
    assert.deepEqual(
      statement.months.map((m) => m.month),
      ["2026-12", "2027-01", "2027-02"],
    );
  });

  it("détail d'un mois", () => {
    assert.equal(linesOfMonth(lines, "2026-12").length, 2);
    assert.equal(linesOfMonth(lines, "2026-11").length, 0);
  });

  it("commission d'une période [du, au[", () => {
    assert.equal(commissionBetween(lines, "2026-12-01", "2026-12-06"), 2400);
    assert.equal(commissionBetween(lines, "2026-12-08", "2026-12-09"), 2000);
    assert.equal(commissionBetween(lines, "2026-12-09", "2026-12-31"), 0);
  });
});

describe("cohérence avec le tableau de bord (même base de calcul)", () => {
  it("le chiffre d'affaires du relevé est EXACTEMENT celui du tableau de bord", () => {
    const orders = [
      order({ amount: 4000, paidAt: at("2026-12-09T10:00:00Z") }),
      order({
        id: "e".repeat(36),
        amount: 9900,
        paidAt: at("2026-12-01T10:00:00Z"),
      }),
      order({
        id: "f".repeat(36),
        amount: 5000,
        status: "EN_ATTENTE",
        paidAt: null,
      }),
      order({ id: "a".repeat(36), amount: 7000, status: "REMBOURSE" }),
    ];
    const clients = [
      fiche({ amountPaid: 3000 }),
      fiche({
        id: "9".repeat(36),
        amountPaid: 6000,
        servedOn: at("2026-12-02T00:00:00Z"),
      }),
      fiche({
        id: "8".repeat(36),
        amountPaid: 9999,
        archivedAt: at("2026-12-09T00:00:00Z"),
      }),
    ];
    const lines = buildLines(orders, clients, FORTY);
    const board = buildAssistantDashboard({
      now: NOW,
      days: 30,
      orders: orders.map((o) => ({
        amount: o.amount,
        status: o.status,
        createdAt: o.createdAt,
        paidAt: o.paidAt,
      })),
      clients: clients.map((c) => ({
        amountPaid: c.amountPaid,
        servedOn: c.servedOn,
        createdAt: c.servedOn,
        archivedAt: c.archivedAt,
        email: null,
        receiptNumber: null,
      })),
      chases: [],
      chasedOrders: [],
      followUps: [],
    });
    const inWindow = lines.filter(
      (l) => l.date >= board.period.from && l.date <= board.period.to,
    );
    assert.equal(
      inWindow.reduce((s, l) => s + l.amount, 0),
      board.revenue.total.current,
    );
    assert.equal(
      inWindow
        .filter((l) => l.kind === "COMMANDE")
        .reduce((s, l) => s + l.amount, 0),
      board.revenue.manual.current,
    );
    assert.equal(
      inWindow
        .filter((l) => l.kind === "WHATSAPP")
        .reduce((s, l) => s + l.amount, 0),
      board.revenue.whatsapp.current,
    );
  });
});

describe("ligne d'un mois", () => {
  const statement = buildStatement(
    buildLines([order({ paidAt: at("2026-11-10T10:00:00Z") })], [], FORTY),
    [],
    NOW,
  );

  it("un mois du relevé est rendu tel quel", () => {
    assert.equal(rowForMonth(statement, "2026-11").commission, 1600);
  });

  it("un mois hors relevé : zéros, avec le solde du dernier mois connu avant lui", () => {
    const future = rowForMonth(statement, "2027-03");
    assert.deepEqual([future.base, future.commission, future.paid], [0, 0, 0]);
    assert.equal(future.balance, statement.months.at(-1)!.balance);
    assert.equal(rowForMonth(statement, "2025-01").balance, 0);
  });
});

describe("commission à venir", () => {
  it("compte les commandes en attente ou échouées, au taux du jour", () => {
    const up = upcomingCommission(
      [
        { amount: 5000, status: "EN_ATTENTE" },
        { amount: 4000, status: "ECHOUE" },
        { amount: 9000, status: "PAYE" },
        { amount: 7000, status: "ANNULE" },
      ],
      FORTY,
      "2026-12-10",
    );
    assert.deepEqual(up, { count: 2, amount: 9000, commission: 3600 });
  });
});

describe("saisies", () => {
  it("jour calendaire réel", () => {
    assert.equal(isCalendarDay("2026-12-10"), true);
    assert.equal(isCalendarDay("2026-02-30"), false);
    assert.equal(isCalendarDay("10/12/2026"), false);
  });

  it("mois demandé : valide ou le mois en cours", () => {
    assert.equal(parseMonth("2026-11", NOW), "2026-11");
    assert.equal(parseMonth("2026-13", NOW), "2026-12");
    assert.equal(parseMonth(undefined, NOW), "2026-12");
    assert.equal(parseMonth("abc", NOW), "2026-12");
    assert.equal(monthOf(NOW), "2026-12");
    assert.equal(monthLabel("2026-12"), "décembre 2026");
  });
});
