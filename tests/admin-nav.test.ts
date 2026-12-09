/**
 * Tests de la navigation d'administration : un lien mort, une entrée active
 * fausse ou une clé SasPay exposée se verraient tout de suite. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildAdminAlerts,
  buildAdminNav,
  initialsOf,
  isActiveNavItem,
  paymentModeOf,
  totalAlerts,
  type AdminCounts,
} from "../lib/admin/nav";

const EMPTY: AdminCounts = {
  quotes: 0,
  messages: 0,
  deliveries: 0,
  toPrepare: 0,
  enRoute: 0,
  whatsapp: 0,
};

describe("menu d'administration", () => {
  const items = buildAdminNav(EMPTY).flatMap((group) => group.items);

  it("garde les 18 entrées, sans doublon d'adresse", () => {
    assert.equal(items.length, 18);
    assert.equal(new Set(items.map((item) => item.href)).size, 18);
    assert.ok(items.every((item) => item.href.startsWith("/admin")));
  });

  it("additionne livraisons et commandes WhatsApp sur « Commandes »", () => {
    const nav = buildAdminNav({
      ...EMPTY,
      deliveries: 3,
      toPrepare: 2,
      enRoute: 1,
      whatsapp: 4,
    });
    const orders = nav
      .flatMap((g) => g.items)
      .find((i) => i.label === "Commandes");
    assert.equal(orders?.badge, 7);
  });

  it("n'active que l'entrée courante (tableau de bord en correspondance exacte)", () => {
    const dashboard = items.find((item) => item.exact)!;
    const orders = items.find((item) => item.href === "/admin/commandes")!;
    assert.equal(isActiveNavItem("/admin", dashboard), true);
    assert.equal(isActiveNavItem("/admin/commandes", dashboard), false);
    assert.equal(isActiveNavItem("/admin/commandes/abc", orders), true);
    assert.equal(isActiveNavItem("/admin/commandes-x", orders), false);
  });
});

describe("cloche « À traiter »", () => {
  it("est vide quand tout est traité", () => {
    assert.deepEqual(buildAdminAlerts(EMPTY), []);
  });

  it("ne liste que les lignes non vides, avec un lien filtré vers la bonne liste", () => {
    const alerts = buildAdminAlerts({
      ...EMPTY,
      toPrepare: 2,
      whatsapp: 1,
      messages: 5,
    });
    assert.deepEqual(
      alerts.map((alert) => alert.key),
      ["a-preparer", "whatsapp", "messages"],
    );
    assert.equal(totalAlerts(alerts), 8);
    assert.match(alerts[0]!.href, /livraison=A_PREPARER/);
    assert.match(alerts[1]!.href, /canal=WHATSAPP/);
  });
});

describe("profil et mode de paiement", () => {
  it("fabrique des initiales lisibles", () => {
    assert.equal(initialsOf("Aïssata Ouédraogo"), "AO");
    assert.equal(initialsOf("admin@reference-informatique.com"), "AD");
    assert.equal(initialsOf("jean.paul@exemple.com"), "JP");
    assert.equal(initialsOf(""), "?");
  });

  it("déduit LIVE / TEST du préfixe sans jamais renvoyer la clé", () => {
    assert.equal(paymentModeOf("sk_live_abc123"), "live");
    assert.equal(paymentModeOf("sk_test_abc123"), "test");
    assert.equal(paymentModeOf("pk_whatever"), "inconnu");
    assert.equal(paymentModeOf(undefined), "absent");
    assert.equal(paymentModeOf(""), "absent");
  });
});
