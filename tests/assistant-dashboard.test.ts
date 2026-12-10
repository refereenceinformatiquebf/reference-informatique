/**
 * Tableau de bord de l'assistant : périodes, chiffre d'affaires, tendances, relances et
 * graphique. Calculs purs, aucune base. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  PERIODS,
  buildAssistantDashboard,
  bucketSize,
  parsePeriod,
  windowFor,
  type DashboardChase,
  type DashboardChasedOrder,
  type DashboardClient,
  type DashboardFollowUp,
  type DashboardInput,
  type DashboardOrder,
} from "../lib/assistant/dashboard";

const NOW = new Date("2026-12-10T15:00:00Z");
const at = (iso: string) => new Date(iso);
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);

const order = (over: Partial<DashboardOrder> = {}): DashboardOrder => ({
  amount: 4000,
  status: "PAYE",
  createdAt: at("2026-12-09T09:00:00Z"),
  paidAt: at("2026-12-09T10:00:00Z"),
  ...over,
});

const client = (over: Partial<DashboardClient> = {}): DashboardClient => ({
  amountPaid: 3000,
  servedOn: at("2026-12-09T00:00:00Z"),
  createdAt: at("2026-12-09T09:00:00Z"),
  archivedAt: null,
  email: "x@exemple.com",
  receiptNumber: null,
  ...over,
});

function dashboard(over: Partial<DashboardInput> = {}, days = 30) {
  return buildAssistantDashboard({
    now: NOW,
    days,
    orders: [],
    clients: [],
    chases: [],
    chasedOrders: [],
    followUps: [],
    ...over,
  });
}

describe("périodes", () => {
  it("propose aujourd'hui, 7, 30 et 90 jours", () => {
    assert.deepEqual(
      PERIODS.map((p) => p.days),
      [1, 7, 30, 90],
    );
  });

  it("lit la période de l'adresse, 30 jours par défaut", () => {
    assert.equal(parsePeriod("7").days, 7);
    assert.equal(parsePeriod("1").days, 1);
    assert.equal(parsePeriod("90").days, 90);
    assert.equal(parsePeriod(undefined).days, 30);
    assert.equal(parsePeriod("999").days, 30);
    assert.equal(parsePeriod("abc").days, 30);
    assert.equal(parsePeriod(["7", "30"]).days, 7);
  });

  it("fenêtre en jours calendaires qui finit aujourd'hui (inclus)", () => {
    const w = windowFor(30, NOW);
    assert.equal(w.end.toISOString(), "2026-12-11T00:00:00.000Z");
    assert.equal(w.from.toISOString(), "2026-11-11T00:00:00.000Z");
    assert.equal(w.prevFrom.toISOString(), "2026-10-12T00:00:00.000Z");
    const today = windowFor(1, NOW);
    assert.equal(today.from.toISOString(), "2026-12-10T00:00:00.000Z");
    assert.equal(today.prevFrom.toISOString(), "2026-12-09T00:00:00.000Z");
  });
});

describe("chiffre d'affaires des commandes manuelles", () => {
  it("compte uniquement les commandes PAYÉES", () => {
    const d = dashboard({
      orders: [
        order({ amount: 4000 }),
        order({ amount: 9999, status: "EN_ATTENTE", paidAt: null }),
        order({ amount: 9999, status: "ECHOUE", paidAt: null }),
        order({ amount: 9999, status: "ANNULE", paidAt: null }),
        order({ amount: 9999, status: "REMBOURSE" }),
      ],
    });
    assert.equal(d.revenue.manual.current, 4000);
    assert.equal(d.orders.paid, 1);
  });

  it("date une commande par son paiement, pas par sa création", () => {
    const d = dashboard({
      orders: [
        order({
          amount: 5000,
          createdAt: at("2026-10-01T09:00:00Z"),
          paidAt: at("2026-12-08T09:00:00Z"),
        }),
      ],
    });
    assert.equal(d.revenue.manual.current, 5000);
  });

  it("une commande payée sans date de paiement est datée de sa création", () => {
    const d = dashboard({
      orders: [order({ paidAt: null, createdAt: at("2026-12-09T09:00:00Z") })],
    });
    assert.equal(d.revenue.manual.current, 4000);
  });

  it("bornes : le premier jour est inclus, la veille appartient à la période précédente, demain est exclu", () => {
    const d = dashboard({
      orders: [
        order({ amount: 1000, paidAt: at("2026-11-11T00:00:00Z") }),
        order({ amount: 2000, paidAt: at("2026-11-10T23:59:59Z") }),
        order({ amount: 4000, paidAt: at("2026-12-10T23:59:59Z") }),
        order({ amount: 8000, paidAt: at("2026-12-11T00:00:00Z") }),
      ],
    });
    assert.equal(d.revenue.manual.current, 1000 + 4000);
    assert.equal(d.revenue.manual.previous, 2000);
  });
});

describe("chiffre d'affaires des clients WhatsApp", () => {
  it("compte les montants des fiches non archivées, à la date du paiement saisie", () => {
    const d = dashboard({
      clients: [
        client({ amountPaid: 3000 }),
        client({ amountPaid: 7000, servedOn: at("2026-10-01T00:00:00Z") }),
        client({ amountPaid: 9999, archivedAt: at("2026-12-09T12:00:00Z") }),
        client({ amountPaid: null }),
        client({ amountPaid: 0 }),
      ],
    });
    assert.equal(d.revenue.whatsapp.current, 3000);
  });

  it("une fiche enregistrée aujourd'hui pour un paiement ancien compte dans l'ancienne période", () => {
    const d = dashboard({
      clients: [
        client({
          amountPaid: 6000,
          servedOn: at("2026-11-01T00:00:00Z"),
          createdAt: at("2026-12-10T08:00:00Z"),
        }),
      ],
    });
    assert.equal(d.revenue.whatsapp.current, 0);
    assert.equal(d.revenue.whatsapp.previous, 6000);
    assert.equal(d.clients.registered.current, 1);
  });
});

describe("total et tendances", () => {
  it("le total est la somme des deux sources", () => {
    const d = dashboard({
      orders: [order({ amount: 4000 })],
      clients: [client({ amountPaid: 3000 })],
    });
    assert.equal(d.revenue.total.current, 7000);
    assert.equal(
      d.revenue.total.current,
      d.revenue.manual.current + d.revenue.whatsapp.current,
    );
  });

  it("compare à la période précédente de même durée", () => {
    const d = dashboard({
      orders: [
        order({ amount: 6000, paidAt: at("2026-12-01T00:00:00Z") }),
        order({ amount: 4000, paidAt: at("2026-11-01T00:00:00Z") }),
      ],
    });
    assert.equal(d.revenue.total.current, 6000);
    assert.equal(d.revenue.total.previous, 4000);
    assert.equal(d.revenue.total.trend?.direction, "up");
    assert.match(
      d.revenue.total.trend?.text ?? "",
      /\+50 % par rapport aux 30 jours précédents/,
    );
  });

  it("baisse et stabilité", () => {
    const down = dashboard({
      orders: [
        order({ amount: 2000, paidAt: at("2026-12-01T00:00:00Z") }),
        order({ amount: 4000, paidAt: at("2026-11-01T00:00:00Z") }),
      ],
    });
    assert.equal(down.revenue.total.trend?.direction, "down");
    const flat = dashboard({
      orders: [
        order({ amount: 4000, paidAt: at("2026-12-01T00:00:00Z") }),
        order({ amount: 4000, paidAt: at("2026-11-01T00:00:00Z") }),
      ],
    });
    assert.equal(flat.revenue.total.trend?.direction, "flat");
  });

  it("aucune donnée : des zéros et pas de tendance inventée", () => {
    const d = dashboard();
    assert.equal(d.revenue.total.current, 0);
    assert.equal(d.revenue.total.trend, null);
    assert.equal(d.followUps.progress, null);
    assert.equal(d.followUps.successRate, null);
    assert.equal(d.followUps.due, 0);
  });

  it("« aujourd'hui » se compare à hier", () => {
    const d = dashboard(
      {
        orders: [
          order({ amount: 4000, paidAt: at("2026-12-10T09:00:00Z") }),
          order({ amount: 2000, paidAt: at("2026-12-09T09:00:00Z") }),
        ],
      },
      1,
    );
    assert.equal(d.revenue.total.current, 4000);
    assert.equal(d.revenue.total.previous, 2000);
    assert.match(d.revenue.total.trend?.text ?? "", /par rapport à hier/);
  });
});

describe("commandes et clients", () => {
  it("compte les commandes créées (sans les annulées) et celles qui attendent le paiement", () => {
    const d = dashboard({
      orders: [
        order(),
        order({ status: "EN_ATTENTE", paidAt: null, amount: 5000 }),
        order({ status: "ECHOUE", paidAt: null, amount: 1000 }),
        order({ status: "ANNULE", paidAt: null, amount: 9999 }),
      ],
    });
    assert.equal(d.orders.created.current, 3);
    assert.equal(d.orders.waiting, 2);
    assert.equal(d.orders.waitingAmount, 6000);
  });

  it("clients enregistrés, avec e-mail et reçus (archivées exclues)", () => {
    const d = dashboard({
      clients: [
        client({ receiptNumber: "REC-2026-000001" }),
        client({ email: null }),
        client({ archivedAt: at("2026-12-09T12:00:00Z") }),
      ],
    });
    assert.equal(d.clients.registered.current, 2);
    assert.equal(d.clients.withEmail, 1);
    assert.equal(d.clients.receipts, 1);
  });
});

describe("relances", () => {
  const fu = (over: Partial<DashboardFollowUp> = {}): DashboardFollowUp => ({
    lastChaseAt: null,
    ...over,
  });

  it("distingue à relancer, jamais relancées et à traiter aujourd'hui (règle des 24 h)", () => {
    const d = dashboard({
      followUps: [
        fu(),
        fu({ lastChaseAt: hoursAgo(24) }),
        fu({ lastChaseAt: hoursAgo(23.99) }),
        fu({ lastChaseAt: hoursAgo(2) }),
      ],
    });
    assert.equal(d.followUps.due, 4);
    assert.equal(d.followUps.neverChased, 1);
    assert.equal(d.followUps.toDo, 2);
  });

  it("progression du jour : relancées aujourd'hui sur (relancées + à traiter)", () => {
    const chases: DashboardChase[] = [
      { orderId: "a", at: hoursAgo(1) },
      { orderId: "a", at: hoursAgo(0.5) },
      { orderId: "b", at: hoursAgo(2) },
      { orderId: "c", at: at("2026-12-09T20:00:00Z") },
    ];
    const d = dashboard({ chases, followUps: [fu(), fu()] });
    assert.equal(d.followUps.chasedToday, 2);
    assert.equal(d.followUps.toDo, 2);
    assert.equal(d.followUps.progress, 50);
  });

  it("progression à 100 % quand tout est traité, et sans valeur quand il n'y a rien", () => {
    const done = dashboard({
      chases: [{ orderId: "a", at: hoursAgo(1) }],
      followUps: [fu({ lastChaseAt: hoursAgo(1) })],
    });
    assert.equal(done.followUps.progress, 100);
    assert.equal(dashboard().followUps.progress, null);
  });

  it("compte les commandes relancées (distinctes) et les compare à la période précédente", () => {
    const chases: DashboardChase[] = [
      { orderId: "a", at: at("2026-12-05T10:00:00Z") },
      { orderId: "a", at: at("2026-12-06T10:00:00Z") },
      { orderId: "b", at: at("2026-12-07T10:00:00Z") },
      { orderId: "c", at: at("2026-11-01T10:00:00Z") },
    ];
    const d = dashboard({ chases });
    assert.equal(d.followUps.chased.current, 2);
    assert.equal(d.followUps.chased.previous, 1);
  });

  describe("payées après relance", () => {
    const chased = (
      over: Partial<DashboardChasedOrder> = {},
    ): DashboardChasedOrder => ({
      id: "a",
      amount: 4000,
      status: "PAYE",
      paidAt: at("2026-12-08T10:00:00Z"),
      ...over,
    });
    const chase = (
      orderId = "a",
      when = "2026-12-07T10:00:00Z",
    ): DashboardChase => ({ orderId, at: at(when) });

    it("compte une commande payée après la relance", () => {
      const d = dashboard({ chases: [chase()], chasedOrders: [chased()] });
      assert.equal(d.followUps.recoveredCount, 1);
      assert.equal(d.followUps.recoveredAmount, 4000);
      assert.equal(d.followUps.successRate, 100);
    });

    it("ne compte pas une commande déjà payée avant la relance", () => {
      const d = dashboard({
        chases: [chase("a", "2026-12-09T10:00:00Z")],
        chasedOrders: [chased()],
      });
      assert.equal(d.followUps.recoveredCount, 0);
      assert.equal(d.followUps.successRate, 0);
    });

    it("ne compte ni les impayées, ni les remboursées, ni les commandes inconnues", () => {
      const d = dashboard({
        chases: [chase("a"), chase("b"), chase("c"), chase("z")],
        chasedOrders: [
          chased({ id: "a", status: "EN_ATTENTE", paidAt: null }),
          chased({ id: "b", status: "REMBOURSE" }),
          chased({ id: "c", status: "ECHOUE", paidAt: null }),
        ],
      });
      assert.equal(d.followUps.recoveredCount, 0);
      assert.equal(d.followUps.successRate, 0);
    });

    it("taux de réussite sur les commandes relancées", () => {
      const d = dashboard({
        chases: [chase("a"), chase("b"), chase("c"), chase("d")],
        chasedOrders: [
          chased({ id: "a" }),
          chased({ id: "b", amount: 6000 }),
          chased({ id: "c", status: "EN_ATTENTE", paidAt: null }),
          chased({ id: "d", status: "EN_ATTENTE", paidAt: null }),
        ],
      });
      assert.equal(d.followUps.recoveredCount, 2);
      assert.equal(d.followUps.recoveredAmount, 10000);
      assert.equal(d.followUps.successRate, 50);
    });

    it("n'est JAMAIS ajouté au chiffre d'affaires (double comptage)", () => {
      const d = dashboard({
        chases: [chase()],
        chasedOrders: [chased({ amount: 9000 })],
      });
      assert.equal(d.followUps.recoveredAmount, 9000);
      assert.equal(d.revenue.total.current, 0);
    });
  });
});

describe("graphique", () => {
  it("un groupe par jour jusqu'à 30 jours, trois jours pour 90 jours", () => {
    assert.equal(bucketSize(1), 1);
    assert.equal(bucketSize(7), 1);
    assert.equal(bucketSize(30), 1);
    assert.equal(bucketSize(90), 3);
    assert.equal(dashboard({}, 1).chart.length, 1);
    assert.equal(dashboard({}, 7).chart.length, 7);
    assert.equal(dashboard({}, 30).chart.length, 30);
    assert.equal(dashboard({}, 90).chart.length, 30);
  });

  it("jours dans l'ordre, le dernier est aujourd'hui", () => {
    const chart = dashboard({}, 7).chart;
    assert.equal(chart[0].date, "2026-12-04");
    assert.equal(chart[6].date, "2026-12-10");
    assert.equal(chart[6].lastDate, "2026-12-10");
    const dates = chart.map((bucket) => bucket.date);
    assert.deepEqual([...dates].sort(), dates);
  });

  it("les groupes de trois jours couvrent la période sans trou", () => {
    const chart = dashboard({}, 90).chart;
    assert.equal(chart[0].date, "2026-09-12");
    assert.equal(chart[0].lastDate, "2026-09-14");
    assert.equal(chart[29].lastDate, "2026-12-10");
  });

  it("la somme du graphique est exactement le chiffre d'affaires", () => {
    for (const days of [1, 7, 30, 90]) {
      const d = dashboard(
        {
          orders: [
            order({ amount: 4000, paidAt: at("2026-12-10T08:00:00Z") }),
            order({ amount: 5000, paidAt: at("2026-12-04T08:00:00Z") }),
            order({ amount: 1500, paidAt: at("2026-10-01T08:00:00Z") }),
          ],
          clients: [
            client({ amountPaid: 3000, servedOn: at("2026-12-10T00:00:00Z") }),
            client({ amountPaid: 2500, servedOn: at("2026-11-20T00:00:00Z") }),
          ],
        },
        days,
      );
      assert.equal(
        d.chart.reduce((s, b) => s + b.manual, 0),
        d.revenue.manual.current,
        `manuel ${days} j`,
      );
      assert.equal(
        d.chart.reduce((s, b) => s + b.whatsapp, 0),
        d.revenue.whatsapp.current,
        `WhatsApp ${days} j`,
      );
    }
  });

  it("place chaque montant dans le bon jour", () => {
    const d = dashboard(
      {
        orders: [order({ amount: 4000, paidAt: at("2026-12-09T22:00:00Z") })],
        clients: [
          client({ amountPaid: 3000, servedOn: at("2026-12-10T00:00:00Z") }),
        ],
      },
      7,
    );
    const nine = d.chart.find((b) => b.date === "2026-12-09");
    const ten = d.chart.find((b) => b.date === "2026-12-10");
    assert.equal(nine?.manual, 4000);
    assert.equal(ten?.whatsapp, 3000);
  });
});

describe("période annoncée", () => {
  it("donne les dates de début et de fin (fin = aujourd'hui)", () => {
    const d = dashboard({}, 7);
    assert.deepEqual(d.period, {
      days: 7,
      from: "2026-12-04",
      to: "2026-12-10",
    });
  });
});

describe("isolation du tableau de bord (lecture du code)", () => {
  const read = (file: string) =>
    readFileSync(path.join(__dirname, "..", file), "utf8");
  const queries = read("lib/assistant/dashboard-queries.ts");

  it("chaque lecture de commandes et de fiches est filtrée par auteur dans la requête", () => {
    assert.ok((queries.match(/createdById: assistant\.id/g) ?? []).length >= 3);
  });

  it("les relances comptées sont celles de CET assistant (son adresse), jamais toutes", () => {
    assert.match(queries, /actorLabel: label/);
    assert.match(queries, /type: CHASE_EVENT_TYPE/);
  });

  it("ne lit aucun champ hors du périmètre de l'assistant", () => {
    for (const forbidden of [
      "accessToken",
      "internalNote",
      "payments",
      "rawPayload",
      "providerSessionId",
      "clientIp",
      "userAgent",
      "fbp",
      "fbc",
      "email: true",
    ]) {
      assert.ok(!queries.includes(forbidden), `ne doit pas lire ${forbidden}`);
    }
  });

  it("l'affichage n'écrit aucune adresse d'administration (la page la fournit)", () => {
    for (const file of [
      "components/assistant/dashboard-view.tsx",
      "components/assistant/revenue-split-chart.tsx",
    ]) {
      assert.doesNotMatch(read(file), /["'`]\/admin/, file);
    }
  });

  it("la page de l'assistant revérifie le rôle et ne charge que SON tableau de bord", () => {
    const page = read("app/assistant/page.tsx");
    assert.match(page, /requireAssistantView\(\)/);
    assert.match(page, /loadAssistantDashboard\(assistant,/);
    assert.doesNotMatch(page, /searchParams[^;]*assistant\b.*id/);
  });

  it("la page du propriétaire exige l'administrateur et refuse tout profil qui n'est pas assistant", () => {
    const page = read("app/admin/equipe/[id]/page.tsx");
    assert.match(page, /requireAdmin\(\)/);
    assert.match(page, /assistant\.role !== "ASSISTANT"\) notFound\(\)/);
  });
});
