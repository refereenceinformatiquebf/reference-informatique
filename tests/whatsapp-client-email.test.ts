/**
 * E-mails aux clients WhatsApp : contenu rendu (échappement, adresses publiques, bloc « autres
 * services » tiré du catalogue réel) et garde-fous de l'envoi. Aucun envoi réel. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { ALL_SERVICE_FAMILIES, PRODUCT_KINDS } from "../lib/catalog";
import { PUBLIC_BASE_URL } from "../lib/public-url";
import {
  SERVICES_URL,
  SHOP_URL,
  otherServices,
} from "../lib/whatsapp-clients/other-services";
import { emailSafeProductName } from "../lib/email/safe-name";

const HELPER = path.join(__dirname, "helpers", "render-email.ts");

/** HTML de l'e-mail, espaces insécables ramenés à des espaces simples. */
function html(template: string, props: Record<string, unknown>): string {
  return execFileSync(
    process.execPath,
    ["--import", "tsx", HELPER, template, JSON.stringify(props)],
    { encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } },
  )
    .replace(/<!-- -->/g, "")
    .replace(/ |&nbsp;/g, " ");
}

const services = otherServices();
const common = {
  otherServices: services,
  servicesUrl: SERVICES_URL,
  shopUrl: SHOP_URL,
};
const confirmation = {
  firstName: "Awa",
  serviceName: "Activation de Windows 11",
  dateLabel: "10 décembre 2026",
  amountLabel: "4 000 F CFA",
  ...common,
};
const receipt = {
  firstName: "Awa",
  serviceName: "Activation de Windows 11",
  amountLabel: "4 000 F CFA",
  receiptNumber: "REC-2026-000007",
  ...common,
};

describe("bloc « autres services »", () => {
  it("reprend les familles de services du catalogue réel, dans l'ordre", () => {
    const names = ALL_SERVICE_FAMILIES.map((f) => f.name.replace(/[  ]/g, " "));
    const titles = services.map((s) => s.title);
    for (const name of names)
      assert.ok(titles.includes(name), `famille absente : ${name}`);
    assert.equal(services.length, ALL_SERVICE_FAMILIES.length + 2);
  });

  it("ajoute la boutique : formations et livres numériques", () => {
    const titles = services.map((s) => s.title);
    assert.ok(titles.includes(PRODUCT_KINDS.formation.plural));
    assert.ok(titles.includes(PRODUCT_KINDS.ebook.plural));
  });

  it("chaque ligne a un titre, un texte et une adresse publique (jamais localhost)", () => {
    for (const item of services) {
      assert.ok(item.title.length > 2 && item.text.length > 10, item.title);
      assert.ok(item.href.startsWith(`${PUBLIC_BASE_URL}/`), item.href);
      assert.ok(!/localhost|127\.0\.0\.1/.test(item.href), item.href);
    }
  });

  it("ne contient ni prix ni promesse chiffrée", () => {
    for (const item of services) {
      assert.doesNotMatch(item.text, /\d\s?(F\s?CFA|FCFA|%|€)/i, item.title);
    }
  });

  it("ne contient pas les formulations à risque pour le fournisseur d'e-mail", () => {
    for (const item of services) {
      assert.doesNotMatch(`${item.title} ${item.text}`, /\bà vie\b/i);
    }
  });
});

describe("e-mail de confirmation", () => {
  const page = html("WhatsappClientConfirmationEmail", confirmation);

  it("s'adresse au client par son prénom et récapitule service, date et montant", () => {
    assert.match(page, /Bonjour Awa,/);
    assert.ok(page.includes("Activation de Windows 11"));
    assert.ok(page.includes("10 décembre 2026"));
    assert.ok(page.includes("4 000 F CFA"));
    assert.ok(page.includes("Montant réglé"));
  });

  it("sans montant connu, la ligne « Montant réglé » disparaît", () => {
    const without = html("WhatsappClientConfirmationEmail", {
      ...confirmation,
      amountLabel: null,
    });
    assert.ok(!without.includes("Montant réglé"));
    assert.ok(without.includes("10 décembre 2026"));
  });

  it("présente les autres services, avec un bouton vers le site", () => {
    assert.ok(page.includes("Nos autres services"));
    for (const item of services)
      assert.ok(page.includes(item.title), item.title);
    assert.ok(page.includes(`href="${SERVICES_URL}"`));
    assert.ok(page.includes(`href="${SHOP_URL}"`));
    assert.ok(page.includes("Découvrir nos services"));
  });

  it("propose le reçu sur demande, sans promettre autre chose", () => {
    assert.ok(page.includes("reçu de paiement"));
    assert.ok(page.includes("Répondez simplement à cet email"));
  });

  it("n'expose aucun numéro de téléphone du client ni adresse locale", () => {
    assert.doesNotMatch(page, /70123456|\+226 70/);
    assert.doesNotMatch(page, /localhost/);
  });

  it("échappe le contenu saisi (aucun HTML injecté)", () => {
    const evil = html("WhatsappClientConfirmationEmail", {
      ...confirmation,
      firstName: "<script>alert(1)</script>",
      serviceName: '"><img src=x onerror=alert(1)>',
    });
    assert.doesNotMatch(evil, /<script>alert/);
    assert.doesNotMatch(evil, /<img src=x/);
    assert.ok(evil.includes("&lt;script&gt;"));
  });
});

describe("e-mail de reçu", () => {
  const page = html("WhatsappClientReceiptEmail", receipt);

  it("annonce le reçu, son numéro, le montant et le PDF joint", () => {
    assert.match(page, /Bonjour Awa,/);
    assert.ok(page.includes("REC-2026-000007"));
    assert.ok(page.includes("4 000 F CFA"));
    assert.ok(page.includes("PDF"));
  });

  it("présente aussi les autres services", () => {
    assert.ok(page.includes("Nos autres services"));
    assert.ok(page.includes(`href="${SERVICES_URL}"`));
  });

  it("échappe le contenu saisi", () => {
    const evil = html("WhatsappClientReceiptEmail", {
      ...receipt,
      firstName: "<b>X</b>",
    });
    assert.doesNotMatch(evil, /<b>X<\/b>/);
  });
});

describe("garde-fous de l'envoi (lecture du code)", () => {
  const source = readFileSync(
    path.join(__dirname, "..", "lib", "email", "send.ts"),
    "utf8",
  );
  const block = source.slice(
    source.indexOf("Clients WhatsApp (base de l'assistant)"),
  );

  it("l'objet ne contient jamais le nom du service", () => {
    const subject =
      /subject: "Votre service Référence Informatique est bien enregistré"/;
    assert.match(block, subject);
  });

  it("le nom du service passe par emailSafeProductName (confirmation et reçu)", () => {
    const uses =
      block.match(/emailSafeProductName\(params\.serviceName\)/g) ?? [];
    assert.ok(uses.length >= 2, `appels trouvés : ${uses.length}`);
  });

  it("emailSafeProductName retire « à vie » et « activé »", () => {
    assert.equal(emailSafeProductName("Windows 11 à vie"), "Windows 11");
    assert.doesNotMatch(emailSafeProductName("Office activé"), /activ/i);
    assert.equal(
      emailSafeProductName("Activation de Windows 11"),
      "Activation de Windows 11",
    );
  });

  it("les deux e-mails sont journalisés sous leur propre modèle", () => {
    assert.match(block, /template: "whatsapp-client"/);
    assert.match(block, /template: "whatsapp-client-receipt"/);
  });
});
