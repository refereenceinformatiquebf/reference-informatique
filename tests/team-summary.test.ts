/**
 * Activité d'un assistant vue par le propriétaire : comptes par période, payées/en attente,
 * montants, dernière activité. Aucune base. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  lastActivity,
  startOfDayUtc,
  summarizeDates,
  summarizeOrders,
  type CountedOrder,
} from "../lib/team/summary";

const NOW = new Date("2026-12-10T15:30:00Z");
const at = (iso: string) => new Date(iso);
const order = (
  createdAt: string,
  status: CountedOrder["status"],
  amount: number,
): CountedOrder => ({ createdAt: at(createdAt), status, amount });

describe("début de journée", () => {
  it("tombe à minuit (heure du Burkina Faso = UTC)", () => {
    assert.equal(startOfDayUtc(NOW).toISOString(), "2026-12-10T00:00:00.000Z");
  });
});

describe("commandes créées par un assistant", () => {
  const orders = [
    order("2026-12-10T09:00:00Z", "EN_ATTENTE", 4000), // aujourd'hui
    order("2026-12-10T00:00:00Z", "PAYE", 5000), // aujourd'hui, pile minuit
    order("2026-12-09T23:59:00Z", "PAYE", 9900), // hier : pas aujourd'hui, mais 7 j
    order("2026-12-04T12:00:00Z", "ECHOUE", 4000), // 7 j (6 j 3 h)
    order("2026-12-02T12:00:00Z", "EN_ATTENTE", 4000), // 30 j, pas 7 j
    order("2026-10-01T12:00:00Z", "PAYE", 4000), // plus vieux
    order("2026-12-08T12:00:00Z", "ANNULE", 7000), // annulée : exclue des montants
  ];
  const summary = summarizeOrders(orders, NOW);

  it("compte le total et chaque période", () => {
    assert.equal(summary.total, 7);
    assert.equal(summary.today, 2);
    assert.equal(summary.last7Days, 5);
    assert.equal(summary.last30Days, 6);
  });

  it("sépare les payées de celles qui attendent un paiement", () => {
    assert.equal(summary.paid, 3);
    assert.equal(summary.waiting, 3);
  });

  it("additionne les montants sans compter les commandes annulées", () => {
    assert.equal(
      summary.amountCreated,
      4000 + 5000 + 9900 + 4000 + 4000 + 4000,
    );
    assert.equal(summary.amountPaid, 5000 + 9900 + 4000);
  });

  it("donne des zéros pour un assistant qui n'a rien créé", () => {
    assert.deepEqual(summarizeOrders([], NOW), {
      total: 0,
      today: 0,
      last7Days: 0,
      last30Days: 0,
      paid: 0,
      waiting: 0,
      amountCreated: 0,
      amountPaid: 0,
    });
  });
});

describe("relances notées", () => {
  it("compte aujourd'hui, 7 jours, 30 jours et le total", () => {
    const summary = summarizeDates(
      [
        at("2026-12-10T08:00:00Z"),
        at("2026-12-09T08:00:00Z"),
        at("2026-12-01T08:00:00Z"),
        at("2026-10-01T08:00:00Z"),
      ],
      NOW,
    );
    assert.deepEqual(summary, {
      total: 4,
      today: 1,
      last7Days: 2,
      last30Days: 3,
    });
  });
});

describe("dernière activité", () => {
  it("prend la plus récente entre commandes et relances", () => {
    assert.equal(
      lastActivity(
        [at("2026-12-01T00:00:00Z")],
        [at("2026-12-05T00:00:00Z")],
      )?.toISOString(),
      "2026-12-05T00:00:00.000Z",
    );
    assert.equal(
      lastActivity([at("2026-12-09T00:00:00Z")], [])?.toISOString(),
      "2026-12-09T00:00:00.000Z",
    );
  });
  it("vaut null sans aucune activité", () => {
    assert.equal(lastActivity([], []), null);
  });
});

describe("actions de l'écran Équipe", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { readFileSync } = require("node:fs") as typeof import("node:fs");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const path = require("node:path") as typeof import("node:path");
  const source = readFileSync(
    path.join(__dirname, "..", "lib/actions/admin/team.ts"),
    "utf8",
  );
  const actions = source
    .split(/^export async function /m)
    .slice(1)
    .map((part) => ({
      name: part.slice(0, part.indexOf("(")),
      body: part.slice(part.indexOf("{")),
    }));

  it("expose l'ajout et le retrait d'un assistant, réservés à l'administrateur", () => {
    assert.deepEqual(actions.map((a) => a.name).sort(), [
      "addAssistantAction",
      "removeAssistantAction",
    ]);
    for (const action of actions) {
      const first = action.body
        .split("\n")
        .slice(1)
        .find((line) => line.trim() !== "");
      assert.match(first ?? "", /await requireAdmin\(\)/, action.name);
    }
  });

  it("ne rétrograde jamais un administrateur en assistant", () => {
    assert.match(source, /existing\?\.role === "ADMIN"/);
    assert.match(source, /garde son rôle/);
  });

  it("le retrait remet un compte client et exige un motif", () => {
    assert.match(source, /role: "CLIENT"/);
    assert.match(source, /reason\.length < 5/);
  });
});
