/**
 * Stock « Licences et codes » : formats, import, masquage, messages, seuils. Règles pures, aucune
 * base. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ACTIVATION_SITE,
  LOW_STOCK_THRESHOLD,
  STOCK_KINDS,
  cleanReason,
  clientMessage,
  detectKind,
  extractValues,
  isGoodReason,
  isStockId,
  isStockKind,
  isValidFor,
  lowStockKinds,
  maskValue,
  normalizeValue,
  parseImportText,
  summarizeStock,
  type StockKind,
  type StockStatus,
} from "../lib/stock/rules";

const ONLINE = "EXPERT-DU-NUMERIQUE-GQUKD-QD7NR";
const OFFLINE = "EXPERT-KRXQP-MYNAA-7DVSX";

describe("formats", () => {
  it("reconnaît les trois types", () => {
    assert.equal(detectKind("6653"), "CODE_4");
    assert.equal(detectKind(ONLINE), "LICENCE_EN_LIGNE");
    assert.equal(detectKind(OFFLINE), "LICENCE_HORS_LIGNE");
  });

  it("ne confond jamais une licence en ligne et une licence hors ligne", () => {
    assert.equal(isValidFor("LICENCE_HORS_LIGNE", ONLINE), false);
    assert.equal(isValidFor("LICENCE_EN_LIGNE", OFFLINE), false);
  });

  it("refuse ce qui ne ressemble à rien", () => {
    for (const bad of [
      "",
      "123",
      "12345",
      "12a4",
      "#0001",
      "EXPERT-DU-NUMERIQUE-AAAA-BBBBB",
      "EXPERT-AAAAA-BBBBB",
      "expert",
      "KEY-12345-12345-12345-12345-12345",
    ]) {
      assert.equal(detectKind(bad), null, bad);
    }
  });

  it("range une valeur copiée d'un PDF : espaces, tirets typographiques, minuscules", () => {
    assert.equal(normalizeValue(" expert-du-numerique-gqukd-qd7nr "), ONLINE);
    assert.equal(normalizeValue("EXPERT‑KRXQP–MYNAA—7DVSX"), OFFLINE);
    assert.equal(normalizeValue("66 53"), "6653");
    assert.equal(normalizeValue("66 53"), "6653");
  });

  it("types et libellés complets", () => {
    assert.deepEqual(
      [...STOCK_KINDS],
      ["CODE_4", "LICENCE_EN_LIGNE", "LICENCE_HORS_LIGNE"],
    );
    assert.equal(isStockKind("CODE_4"), true);
    assert.equal(isStockKind("AUTRE"), false);
  });
});

describe("masquage (D19)", () => {
  it("ne laisse jamais une valeur utilisable", () => {
    assert.equal(maskValue("CODE_4", "6653"), "••53");
    assert.ok(!maskValue("CODE_4", "6653").includes("66"));
    const online = maskValue("LICENCE_EN_LIGNE", ONLINE);
    assert.equal(online, "••••-QD7NR".replace("QD7NR", ONLINE.slice(-4)));
    assert.ok(!online.includes("GQUKD"));
    assert.ok(!maskValue("LICENCE_HORS_LIGNE", OFFLINE).includes("KRXQP"));
  });
});

describe("import par texte collé", () => {
  it("lit une valeur par ligne, tous types mélangés", () => {
    const report = parseImportText(`6653\n${ONLINE}\n${OFFLINE}\n1743`);
    assert.equal(report.items.length, 4);
    assert.deepEqual(
      report.items.map((i) => i.kind),
      ["CODE_4", "LICENCE_EN_LIGNE", "LICENCE_HORS_LIGNE", "CODE_4"],
    );
    assert.equal(report.invalid.length, 0);
  });

  it("accepte virgules, points-virgules et espaces comme séparateurs", () => {
    const report = parseImportText(`6653, 1743; 4502  9981`);
    assert.equal(report.items.length, 4);
  });

  it("compte les doublons du texte une seule fois", () => {
    const report = parseImportText("6653\n6653\n1743");
    assert.equal(report.items.length, 2);
    assert.deepEqual(report.duplicates, ["6653"]);
  });

  it("signale le non reconnu sans rien écrire de faux (numéros de ticket compris)", () => {
    const report = parseImportText("6653\n#0001\nbonjour\nEXPERT-12");
    assert.equal(report.items.length, 1);
    assert.deepEqual(
      report.invalid.map((i) => i.raw),
      ["#0001", "bonjour", "EXPERT-12"],
    );
  });

  it("avec un type attendu, refuse les valeurs d'un autre type", () => {
    const report = parseImportText(`6653\n${ONLINE}`, "CODE_4");
    assert.equal(report.items.length, 1);
    assert.equal(report.invalid.length, 1);
    assert.match(report.invalid[0].reason, /code d'activation/);
  });

  it("texte vide : rapport vide", () => {
    const report = parseImportText("  \n\n ");
    assert.deepEqual(report, { items: [], duplicates: [], invalid: [] });
  });

  it("cinquante valeurs d'un lot complet", () => {
    const codes = Array.from({ length: 50 }, (_, i) => String(1000 + i * 7));
    const report = parseImportText(codes.join("\n"), "CODE_4");
    assert.equal(report.items.length, 50);
  });
});

describe("extraction depuis le texte d'un PDF de lot", () => {
  const pdfText = `L'Expert du Numérique Licences en ligne — Lot 2/10
#0001 ${ONLINE} Licence en ligne Connexion requise #0002 EXPERT-DU-NUMERIQUE-AYP4W-7MS3X
#0003 ${ONLINE}`;

  it("garde les licences de la bonne forme, sans doublon, dans l'ordre", () => {
    assert.deepEqual(extractValues(pdfText, "LICENCE_EN_LIGNE"), [
      ONLINE,
      "EXPERT-DU-NUMERIQUE-AYP4W-7MS3X",
    ]);
  });

  it("ignore numéros de ticket, libellés et valeurs d'un autre type", () => {
    assert.deepEqual(extractValues(pdfText, "CODE_4"), []);
    assert.deepEqual(extractValues(pdfText, "LICENCE_HORS_LIGNE"), []);
  });

  it("codes à 4 chiffres : isolés seulement (jamais #0001, 2/10, ni un nombre plus long)", () => {
    const text =
      "Codes d'activation — Lot 2/10 #0001 Code : 6653 expertdunumerique.com/activation 12345 6653 #0002 1743";
    assert.deepEqual(extractValues(text, "CODE_4"), ["6653", "1743"]);
  });

  it("tirets typographiques et minuscules d'un copier-coller", () => {
    assert.deepEqual(
      extractValues("expert‑krxqp–mynaa—7dvsx", "LICENCE_HORS_LIGNE"),
      [OFFLINE],
    );
  });
});

describe("message au client (D21)", () => {
  it("code : indique le site d'activation et la valeur", () => {
    const text = clientMessage("CODE_4", "6653", { firstName: "Awa" });
    assert.match(text, /^Bonjour Awa,/);
    assert.ok(text.includes("*6653*"));
    assert.ok(text.includes(ACTIVATION_SITE));
  });

  it("licence en ligne : connexion internet nécessaire", () => {
    const text = clientMessage("LICENCE_EN_LIGNE", ONLINE, {
      firstName: "Awa",
    });
    assert.ok(text.includes(`*${ONLINE}*`));
    assert.match(text, /connexion internet est nécessaire/);
    assert.ok(!text.includes(ACTIVATION_SITE));
  });

  it("licence hors ligne : un appareil, sans connexion", () => {
    const text = clientMessage("LICENCE_HORS_LIGNE", OFFLINE, {
      firstName: "Awa",
    });
    assert.match(text, /un appareil/);
    assert.match(text, /sans connexion internet/);
  });

  it("sans prénom : formule neutre ; jamais de prix ni de promesse chiffrée", () => {
    for (const kind of STOCK_KINDS) {
      const text = clientMessage(
        kind,
        kind === "CODE_4"
          ? "6653"
          : kind === "LICENCE_EN_LIGNE"
            ? ONLINE
            : OFFLINE,
        {},
      );
      assert.match(text, /^Bonjour,/);
      assert.doesNotMatch(text, /F\s?CFA|FCFA|€|\d+\s?%/i);
      assert.match(text, /personnelle|personnel/);
    }
  });
});

describe("chiffres et alertes (D22)", () => {
  const make = (kind: StockKind, status: StockStatus, n: number) =>
    Array.from({ length: n }, () => ({ kind, status }));

  it("compte par type et par statut", () => {
    const counts = summarizeStock([
      ...make("CODE_4", "DISPONIBLE", 40),
      ...make("CODE_4", "ENVOYE", 8),
      ...make("CODE_4", "RETIRE", 2),
      ...make("LICENCE_EN_LIGNE", "DISPONIBLE", 50),
    ]);
    assert.deepEqual(counts.CODE_4, {
      available: 40,
      sent: 8,
      withdrawn: 2,
      total: 50,
      low: false,
      empty: false,
    });
    assert.equal(counts.LICENCE_EN_LIGNE.available, 50);
    assert.equal(counts.LICENCE_HORS_LIGNE.total, 0);
  });

  it(`alerte à ${LOW_STOCK_THRESHOLD} disponibles ou moins, pas à ${LOW_STOCK_THRESHOLD + 1}`, () => {
    const at10 = summarizeStock([
      ...make("CODE_4", "DISPONIBLE", LOW_STOCK_THRESHOLD),
    ]);
    const at11 = summarizeStock([
      ...make("CODE_4", "DISPONIBLE", LOW_STOCK_THRESHOLD + 1),
    ]);
    assert.deepEqual(lowStockKinds(at10), [
      { kind: "CODE_4", available: 10, empty: false },
    ]);
    assert.deepEqual(lowStockKinds(at11), []);
  });

  it("épuisé = alerte « vide » ; jamais approvisionné = pas d'alerte", () => {
    const empty = summarizeStock([...make("CODE_4", "ENVOYE", 5)]);
    assert.deepEqual(lowStockKinds(empty), [
      { kind: "CODE_4", available: 0, empty: true },
    ]);
    assert.deepEqual(lowStockKinds(summarizeStock([])), []);
  });
});

describe("saisies", () => {
  it("motif : nettoyé, 5 caractères au moins", () => {
    assert.equal(cleanReason("  clé   défectueuse \n"), "clé défectueuse");
    assert.equal(isGoodReason("ok"), false);
    assert.equal(isGoodReason("clé défectueuse"), true);
    assert.equal(cleanReason("x".repeat(400)).length, 300);
  });

  it("identifiant de valeur", () => {
    assert.equal(isStockId("3f9a1c7b-1111-4222-8333-444455556666"), true);
    assert.equal(isStockId("../x"), false);
  });
});
