/**
 * Tests des calculs du tableau de bord : une tendance fausse ou des parts qui
 * ne font pas 100 % se verraient tout de suite. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  barWidths,
  sharesOf,
  tallyCountries,
  trendOf,
} from "../lib/admin/dashboard-math";

describe("trendOf", () => {
  it("ne montre rien quand il n'y a rien à comparer", () => {
    assert.equal(trendOf(0, 0, "vs 7 j précédents"), null);
  });

  it("n'invente pas de pourcentage quand la période précédente était vide", () => {
    assert.deepEqual(trendOf(5000, 0, "x"), {
      text: "Premières ventes",
      direction: "up",
    });
  });

  it("calcule la hausse et la baisse", () => {
    assert.deepEqual(trendOf(118, 100, "vs 7 j précédents"), {
      text: "+18 % vs 7 j précédents",
      direction: "up",
    });
    assert.deepEqual(trendOf(60, 100, "vs 7 j précédents"), {
      text: "−40 % vs 7 j précédents",
      direction: "down",
    });
  });

  it("dit « stable » sous 1 %", () => {
    const trend = trendOf(1004, 1000, "vs 30 j précédents");
    assert.equal(trend?.direction, "flat");
    assert.match(trend!.text, /^stable/);
  });

  it("montre −100 % quand tout a disparu", () => {
    assert.deepEqual(trendOf(0, 4000, "x"), {
      text: "−100 % x",
      direction: "down",
    });
  });
});

describe("sharesOf", () => {
  it("fait toujours 100 %", () => {
    for (const values of [[1, 1, 1], [5, 3, 2], [7], [1, 2, 3, 4, 5, 6, 7]]) {
      const shares = sharesOf(values);
      assert.equal(
        shares.reduce((a, b) => a + b, 0),
        100,
        values.join(","),
      );
    }
  });

  it("donne l'arrondi au plus fort reste (34 / 33 / 33)", () => {
    assert.deepEqual(sharesOf([1, 1, 1]), [34, 33, 33]);
  });

  it("renvoie des zéros quand le total est nul", () => {
    assert.deepEqual(sharesOf([0, 0]), [0, 0]);
    assert.deepEqual(sharesOf([]), []);
  });
});

describe("barWidths", () => {
  it("met la plus grande valeur à 100 et garde une barre visible aux petites", () => {
    assert.deepEqual(barWidths([200, 100, 1]), [100, 50, 4]);
    assert.deepEqual(barWidths([0, 0]), [0, 0]);
  });
});

describe("tallyCountries", () => {
  it("préfère le pays du profil, sinon l'indicatif, sinon « Non précisé »", () => {
    const rows = [
      { country: "Burkina Faso", phone: null },
      { country: null, phone: "+226 70 12 34 56" },
      { country: null, phone: "+225 07 00 00 00" },
      { country: "", phone: "70123456" },
      { country: null, phone: null },
    ];
    assert.deepEqual(
      tallyCountries(rows),
      [
        { name: "Burkina Faso", count: 2 },
        { name: "Côte d'Ivoire", count: 1 },
        { name: "Non précisé", count: 2 },
      ].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fr")),
    );
  });

  it("limite la liste et trie du plus fréquent au moins fréquent", () => {
    const rows = ["Mali", "Mali", "Niger", "Togo", "Bénin"].map((country) => ({
      country,
      phone: null,
    }));
    const tally = tallyCountries(rows, 2);
    assert.equal(tally.length, 2);
    assert.deepEqual(tally[0], { name: "Mali", count: 2 });
  });
});
