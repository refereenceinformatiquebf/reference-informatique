/**
 * Page de vente de la clé et son formulaire : règles de saisie, garde-fous de l'action serveur,
 * client sans e-mail, textes sans pression ni chiffre inventé. Aucune base, aucun envoi. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { KEYS } from "../lib/catalog/keys";
import {
  isPlaceholderEmail,
  placeholderEmail,
} from "../lib/checkout/placeholder-email";
import { buildPaymentReminderMessage } from "../lib/checkout/reminder-message";
import { reminderMessageForOrder } from "../lib/checkout/reminder-message";
import * as COPY from "../lib/key-order/copy";
import {
  BF_CITIES,
  OTHER_CITY,
  confirmationMessage,
  deliveryBounds,
  keyOrderSchema,
  parseBurkinaPhone,
  wishFromNote,
  wishLabel,
  wishNote,
} from "../lib/key-order/rules";

const read = (file: string) =>
  fs.readFileSync(path.join(__dirname, "..", file), "utf8");

const TODAY = "2026-12-19";

const valid = {
  firstName: "Awa",
  lastName: "Ouédraogo",
  phone: "70 12 34 56",
  city: "Ouagadougou",
  address: "Cissin, près de la station",
  when: "asap",
  quantity: "1",
  email: "",
};
const parse = (over: Record<string, string> = {}) =>
  keyOrderSchema(TODAY).safeParse({ ...valid, ...over });

describe("numéro burkinabè", () => {
  it("reconnaît le même numéro écrit de toutes les façons", () => {
    for (const raw of [
      "70 12 34 56",
      "70123456",
      "+226 70123456",
      "+226 70 12 34 56",
      "0022670123456",
      "22670123456",
      " 70-12-34-56 ",
    ]) {
      assert.equal(parseBurkinaPhone(raw), "70123456", raw);
    }
  });

  it("refuse ce qui n'est pas un numéro du Burkina Faso", () => {
    for (const raw of ["", "123", "7012345", "701234567", "+225 0701234567"]) {
      assert.equal(parseBurkinaPhone(raw), null, raw);
    }
  });
});

describe("le formulaire", () => {
  it("accepte une commande complète « le plus tôt possible », e-mail facultatif", () => {
    const result = parse();
    assert.ok(result.success);
    assert.deepEqual(result.data, {
      firstName: "Awa",
      lastName: "Ouédraogo",
      phone: "70123456",
      city: "Ouagadougou",
      address: "Cissin, près de la station",
      wish: { kind: "asap" },
      quantity: 1,
      email: null,
    });
  });

  it("garde l'e-mail s'il est donné (en minuscules)", () => {
    const result = parse({ email: "Awa.O@Exemple.com" });
    assert.ok(result.success);
    assert.equal(result.data.email, "awa.o@exemple.com");
  });

  it("refuse une adresse e-mail incorrecte, un numéro faux, un nom ou un lieu trop courts", () => {
    const wrong: Record<string, string>[] = [
      { email: "pas-un-mail" },
      { phone: "12345" },
      { firstName: "A" },
      { lastName: "" },
      { address: "Ici" },
      { city: "" },
    ];
    for (const bad of wrong) {
      assert.equal(parse(bad).success, false, JSON.stringify(bad));
    }
  });

  it("« Autre ville » exige le nom de la ville, et c'est lui qui est enregistré", () => {
    assert.equal(parse({ city: OTHER_CITY }).success, false);
    const result = parse({ city: OTHER_CITY, otherCity: "Pouytenga" });
    assert.ok(result.success);
    assert.equal(result.data.city, "Pouytenga");
    assert.ok(BF_CITIES.includes("Ouagadougou"));
  });

  it("le jour de livraison : de demain à dans 30 jours, jamais avant ni après", () => {
    assert.deepEqual(deliveryBounds(TODAY), {
      min: "2026-12-20",
      max: "2027-01-18",
    });
    const day = (date: string) => parse({ when: "date", date });
    assert.equal(day("2026-12-20").success, true);
    assert.equal(day("2027-01-18").success, true);
    for (const bad of [
      "2026-12-19",
      "2026-12-01",
      "2027-01-19",
      "",
      "demain",
    ]) {
      assert.equal(day(bad).success, false, bad);
    }
    const ok = day("2026-12-24");
    assert.ok(ok.success);
    assert.deepEqual(ok.data.wish, { kind: "date", day: "2026-12-24" });
  });

  it("le nombre de clés : de 1 à 5", () => {
    assert.equal(parse({ quantity: "5" }).success, true);
    for (const bad of ["0", "6", "-1", "1.5", "beaucoup"]) {
      assert.equal(parse({ quantity: bad }).success, false, bad);
    }
  });

  it("le montant ne vient jamais du formulaire : le schéma n'a aucun champ de prix", () => {
    const result = keyOrderSchema(TODAY).safeParse({
      ...valid,
      amount: "1",
      price: "1",
    });
    assert.ok(result.success);
    assert.ok(!("amount" in result.data) && !("price" in result.data));
  });
});

describe("jour voulu et message de confirmation", () => {
  it("s'écrit et se relit dans la note de la commande", () => {
    assert.equal(wishLabel({ kind: "asap" }), "le plus tôt possible");
    const note = wishNote({ kind: "date", day: "2026-12-27" });
    assert.equal(note, "Livraison souhaitée : le dimanche 27 décembre 2026.");
    assert.equal(wishFromNote(note), "le dimanche 27 décembre 2026");
    assert.equal(
      wishFromNote(`${note}\nAutre ligne de l'équipe`),
      "le dimanche 27 décembre 2026",
    );
    assert.equal(wishFromNote("Rappeler le client"), null);
    assert.equal(wishFromNote(null), null);
  });

  it("le message à l'équipe reprend la référence et la livraison", () => {
    const message = confirmationMessage({
      reference: "3F9A1C7B",
      firstName: "Awa",
      quantity: 2,
      city: "Bobo-Dioulasso",
      address: "Secteur 22, près du marché",
      wish: "le plus tôt possible",
    });
    for (const part of [
      "Awa",
      "3F9A1C7B",
      "2",
      "Bobo-Dioulasso",
      "Secteur 22",
      "le plus tôt possible",
    ]) {
      assert.ok(message.includes(part), part);
    }
  });
});

describe("client sans adresse e-mail", () => {
  it("l'adresse technique est reconnue, une vraie adresse jamais", () => {
    const technical = placeholderEmail("22670123456");
    assert.equal(
      technical,
      "sans-email.22670123456@reference-informatique.com",
    );
    assert.equal(isPlaceholderEmail(technical), true);
    assert.equal(isPlaceholderEmail(technical.toUpperCase()), true);
    for (const real of [
      "awa@gmail.com",
      "hello@reference-informatique.com",
      "sans-email@reference-informatique.com",
      null,
      undefined,
      "",
    ]) {
      assert.equal(isPlaceholderEmail(real), false, String(real));
    }
  });

  it("aucun e-mail ne lui est jamais envoyé : l'envoi les écarte tous", () => {
    const send = read("lib/email/send.ts");
    assert.match(
      send,
      /filter\(\s*\(recipient\) => !isPlaceholderEmail\(recipient\.email\)/,
    );
    assert.match(
      send,
      /if \(recipients\.length === 0\) \{[\s\S]*status: "SKIPPED"[\s\S]*return;/,
    );
    assert.match(
      read("lib/orders.ts"),
      /isPlaceholderEmail\(email\) \? null : email/,
    );
  });

  it("la relance WhatsApp ne cite jamais l'adresse technique", () => {
    const order = {
      status: "EN_ATTENTE",
      channel: "WHATSAPP",
      quantity: 1,
      profile: {
        name: "Awa Ouédraogo",
        email: placeholderEmail("22670123456"),
      },
      product: {
        name: "Clé de Formations Complètes",
        slug: "cle-formations-completes",
      },
    };
    const message = reminderMessageForOrder(order, {
      delivery: "cle-physique",
    });
    assert.doesNotMatch(message, /sans-email/);
    assert.match(message, /Clé de Formations Complètes/);
    // Une commande WhatsApp n'a pas de lien de paiement : le client paie avec l'équipe.
    assert.doesNotMatch(message, /\/commande\//);
    assert.ok(
      buildPaymentReminderMessage({ clientName: "A", productName: "B" })
        .length > 0,
    );
  });
});

describe("l'action serveur (lecture du code)", () => {
  const source = read("lib/actions/key-order.ts");
  const body = source.slice(
    source.indexOf("export async function submitKeyOrderAction"),
  );
  const at = (needle: string) => body.indexOf(needle);

  it("un robot (champ piège) est renvoyé sans rien enregistrer", () => {
    assert.match(
      body,
      /if \(isHoneypotFilled\(formData\)\) redirect\(KEY_PATH\)/,
    );
    assert.ok(at("isHoneypotFilled") < at("safeParse"));
  });

  it("rien n'est écrit tant que les champs sont faux : la vérification précède le pays, les limites et la base", () => {
    const order = [
      "safeParse",
      "getVisitorCountry",
      "enforceRateLimit",
      "ensureProductRow",
      "resolveKeyClient",
      "saveKeyOrder",
    ];
    const positions = order.map(at);
    assert.ok(
      positions.every((p) => p > 0),
      "toutes les étapes sont présentes",
    );
    assert.deepEqual(
      [...positions].sort((a, b) => a - b),
      positions,
      "dans cet ordre",
    );
  });

  it("le pays est revérifié côté serveur, avec un refus pour tout autre pays que le Burkina Faso", () => {
    assert.match(
      body,
      /isProductAvailable\(product, await getVisitorCountry\(\)\)/,
    );
    assert.match(body, /return \{ error: NOT_AVAILABLE \}/);
  });

  it("le prix vient du catalogue, jamais du formulaire", () => {
    assert.match(body, /unitPrice: product\.price/);
    assert.doesNotMatch(source, /formData\.get\("(amount|price|prix|total)"\)/);
  });

  it("limites de débit par adresse IP ET par numéro ; redirection hors du try/catch", () => {
    assert.match(body, /enforceRateLimit\("key-order", \d+/);
    assert.match(
      body,
      /enforceRateLimit\("key-order-phone", \d+, [^)]*input\.phone\)/,
    );
    assert.ok(at("redirect(target)") > at("} catch (error)"));
  });

  it("prévient l'équipe avec le jour voulu, sans bloquer le client", () => {
    assert.match(body, /runAfterResponse\(/);
    assert.match(body, /event: "created"/);
    assert.match(body, /note: wishNote\(input\.wish\)/);
  });
});

describe("la page", () => {
  it("a une adresse courte, sa propre page et sa page de remerciement", () => {
    for (const file of [
      "app/cle-formations-completes/page.tsx",
      "app/cle-formations-completes/merci/page.tsx",
    ]) {
      assert.ok(fs.existsSync(path.join(__dirname, "..", file)), file);
    }
    assert.match(read("lib/catalog/paths.ts"), /KEY_SLUG,\n\]\);/);
  });

  it("le prix et le contenu viennent du catalogue : aucun prix écrit en dur dans la page ni dans les textes", () => {
    for (const file of [
      "app/cle-formations-completes/page.tsx",
      "lib/key-order/copy.ts",
      "components/key/key-order-form.tsx",
    ]) {
      assert.doesNotMatch(read(file), /\b(12|25)[  .]?000\b/, file);
    }
  });

  it("le formulaire n'est montré qu'au Burkina Faso ; un visiteur étranger voit un message", () => {
    const page = read("app/cle-formations-completes/page.tsx");
    assert.match(
      page,
      /const canOrder = isProductAvailable\(product, await getVisitorCountry\(\)\)/,
    );
    assert.match(page, /canOrder \? \(\s*<KeyOrderForm/);
    assert.match(page, /robots: abroad/);
  });

  it("la page de remerciement n'accepte qu'une commande de cette clé passée par ce formulaire", () => {
    const thanks = read("app/cle-formations-completes/merci/page.tsx");
    assert.match(thanks, /isOrderIdShape\(id\)/);
    assert.match(thanks, /order\.product\?\.slug !== KEY_SLUG/);
    assert.match(thanks, /order\.channel !== "WHATSAPP"/);
    // Elle ne lit ni le téléphone ni l'e-mail du client : seulement ce qu'il vient de saisir.
    const select = thanks.slice(thanks.indexOf("select: {"));
    assert.doesNotMatch(
      select.slice(0, select.indexOf("});")),
      /\b(phone|email)\s*:/,
    );
  });
});

describe("les textes", () => {
  const all = JSON.stringify(COPY);

  it("aucune pression inventée : ni compte à rebours, ni stock limité, ni « dernières places »", () => {
    for (const pattern of [
      /plus que \d/i,
      /stock limit/i,
      /offre limit/i,
      /derni[eè]res? (cl[ée]s?|places?)/i,
      /expire/i,
      /compte à rebours/i,
      /garanti/i,
      /rembours/i,
      /meilleure/i,
    ]) {
      assert.doesNotMatch(all, pattern, String(pattern));
    }
  });

  it("chaque formation du catalogue a sa phrase « ce que vous saurez faire » et sa pastille", () => {
    const key = KEYS.find(
      (product) => product.slug === "cle-formations-completes",
    );
    assert.ok(key?.contents);
    const names = key.contents.flatMap((group) =>
      group.items.map((item) => item.name),
    );
    assert.equal(names.length, 11);
    for (const name of names) {
      assert.ok(COPY.MODULE_OUTCOMES[name], `phrase manquante : ${name}`);
      assert.ok(COPY.MODULE_TILES[name], `pastille manquante : ${name}`);
    }
  });

  it("dit la même chose partout sur la suite : un message WhatsApp, pas un appel", () => {
    assert.doesNotMatch(all, /nous vous appelons|notre appel/i);
  });

  it("le produit du catalogue porte bien les faits utilisés par la page", () => {
    const key = KEYS.find(
      (product) => product.slug === "cle-formations-completes",
    );
    assert.ok(key);
    assert.deepEqual(key.restrictedTo, ["BF"]);
    assert.equal(key.delivery, "cle-physique");
    assert.equal(key.price, 12000);
    assert.equal(key.compareAtPrice, 25000);
  });
});
