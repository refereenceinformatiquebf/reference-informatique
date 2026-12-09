/**
 * Frise de progression d'une commande : chaque statut doit dire clairement où
 * en est le client. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { orderProgress } from "../lib/checkout/progress";

const states = (steps: ReturnType<typeof orderProgress>) =>
  steps.map((step) => step.state);

describe("frise de commande", () => {
  it("a toujours trois étapes, la première étant franchie", () => {
    for (const status of [
      "EN_ATTENTE",
      "PAYE",
      "ECHOUE",
      "ANNULE",
      "REMBOURSE",
    ] as const) {
      const steps = orderProgress(status);
      assert.deepEqual(
        steps.map((step) => step.key),
        ["commande", "paiement", "acces"],
      );
      assert.equal(steps[0].state, "done", status);
    }
  });

  it("paiement en cours : on attend, rien n'est arrêté", () => {
    assert.deepEqual(states(orderProgress("EN_ATTENTE")), [
      "done",
      "current",
      "todo",
    ]);
  });

  it("achat en ligne payé : tout est franchi", () => {
    assert.deepEqual(states(orderProgress("PAYE")), ["done", "done", "done"]);
    assert.equal(orderProgress("PAYE")[2].label, "Accès");
  });

  it("clé USB payée : la livraison reste en cours jusqu'à la remise", () => {
    const key = (deliveryStatus: "A_PREPARER" | "EN_LIVRAISON" | "LIVREE") =>
      orderProgress("PAYE", { isKey: true, deliveryStatus });
    assert.deepEqual(states(key("A_PREPARER")), ["done", "done", "current"]);
    assert.equal(key("A_PREPARER")[2].hint, "Clé en préparation");
    assert.equal(key("EN_LIVRAISON")[2].hint, "Clé en route");
    assert.deepEqual(states(key("LIVREE")), ["done", "done", "done"]);
    assert.equal(key("LIVREE")[2].label, "Livraison");
  });

  it("clé payée sans statut de livraison : considérée en préparation", () => {
    assert.equal(
      orderProgress("PAYE", { isKey: true })[2].hint,
      "Clé en préparation",
    );
  });

  it("paiement échoué ou annulé : arrêt sur l'étape du paiement", () => {
    for (const status of ["ECHOUE", "ANNULE"] as const)
      assert.deepEqual(states(orderProgress(status)), [
        "done",
        "stopped",
        "todo",
      ]);
  });

  it("remboursée : payée puis arrêtée à l'accès", () => {
    assert.deepEqual(states(orderProgress("REMBOURSE")), [
      "done",
      "done",
      "stopped",
    ]);
  });
});
