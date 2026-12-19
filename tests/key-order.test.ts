/**
 * Page de vente de la clé et son formulaire : règles de saisie, garde-fous de l'action serveur,
 * client sans e-mail, textes sans pression ni chiffre inventé. Aucune base, aucun envoi. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { isOrderableByLink, isProductAvailable } from "../lib/catalog";
import { KEYS } from "../lib/catalog/keys";
import {
  isPlaceholderEmail,
  placeholderEmail,
} from "../lib/checkout/placeholder-email";
import { buildPaymentReminderMessage } from "../lib/checkout/reminder-message";
import { reminderMessageForOrder } from "../lib/checkout/reminder-message";
import { afterPaymentSentence } from "../lib/email/templates/delivery-copy";
import { isFocusPath } from "../lib/focus";
import {
  BF_STATIONS,
  STATION_ANY,
  STATION_CHOICES,
  STATION_OTHER,
  addressWithPosition,
  parsePosition,
  splitAddress,
  stationLine,
} from "../lib/key-order/delivery";
import * as COPY from "../lib/key-order/copy";
import { REVIEWS, SHIPMENTS } from "../lib/key-order/reviews";
import {
  BF_CITIES,
  KEY_ORDER_PATH,
  OTHER_CITY,
  confirmationMessage,
  decidePayment,
  deliveryBounds,
  isOuagadougou,
  keyNoteSummary,
  keyOrderSchema,
  mergeFaq,
  modeFromNote,
  modeLabel,
  orderNote,
  parseBurkinaPhone,
  wishFromNote,
  wishLabel,
  wishNote,
} from "../lib/key-order/rules";

// La copie de travail peut être en CRLF (Git sous Windows) : les repères multilignes s'écrivent en LF.
const read = (file: string) =>
  fs
    .readFileSync(path.join(__dirname, "..", file), "utf8")
    .replace(/\r\n/g, "\n");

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
      mode: "livraison",
      payment: "delivery",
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
    const result = parse({
      city: OTHER_CITY,
      otherCity: "Pouytenga",
      email: "awa@exemple.com",
    });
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

describe("livraison à Ouagadougou, expédition ailleurs ; paiement", () => {
  it("Ouagadougou est reconnue quelle que soit l'écriture", () => {
    for (const city of [
      "Ouagadougou",
      "ouagadougou",
      "OUAGADOUGOU",
      " Ouaga ",
      "Ouagadougou ",
    ]) {
      assert.equal(isOuagadougou(city), true, city);
    }
    for (const city of [
      "Bobo-Dioulasso",
      "Koudougou",
      "",
      "Ouahigouya",
      "Ouagadougou-Nord 2",
    ]) {
      assert.equal(isOuagadougou(city), false, city);
    }
  });

  it("Ouagadougou : livraison, paiement à la livraison par défaut, en ligne si le client le choisit", () => {
    const delivery = parse();
    assert.ok(delivery.success);
    assert.equal(delivery.data.mode, "livraison");
    assert.equal(delivery.data.payment, "delivery");
    const online = parse({ pay: "online", email: "awa@exemple.com" });
    assert.ok(online.success);
    assert.equal(online.data.payment, "online");
    assert.equal(online.data.mode, "livraison");
  });

  it("autre ville : expédition, paiement TOUJOURS en ligne, même si la requête demande la livraison", () => {
    for (const pay of ["delivery", "online", undefined]) {
      const result = parse({
        city: "Bobo-Dioulasso",
        email: "awa@exemple.com",
        ...(pay ? { pay } : {}),
      });
      assert.ok(result.success, String(pay));
      assert.equal(result.data.mode, "expedition");
      assert.equal(result.data.payment, "online", String(pay));
    }
    assert.equal(decidePayment("Bobo-Dioulasso", "delivery"), "online");
    assert.equal(decidePayment("Ouagadougou", undefined), "delivery");
    assert.equal(decidePayment("Ouagadougou", "online"), "online");
  });

  it("« ouaga » tapé dans « autre ville » est bien Ouagadougou (livraison, paiement à la livraison possible)", () => {
    const result = parse({ city: OTHER_CITY, otherCity: "ouaga" });
    assert.ok(result.success);
    assert.equal(result.data.city, "Ouagadougou");
    assert.equal(result.data.mode, "livraison");
    assert.equal(result.data.payment, "delivery");
  });

  it("l'e-mail n'est jamais obligatoire, même pour payer en ligne", () => {
    const cases: Record<string, string>[] = [
      { city: "Bobo-Dioulasso" },
      { pay: "online" },
      { pay: "delivery" },
    ];
    for (const overrides of cases) {
      const result = parse(overrides);
      assert.ok(result.success, JSON.stringify(overrides));
      assert.equal(result.data.email, null);
    }
    const form = read("components/key/key-order-form.tsx");
    assert.match(form, /\{PAYMENT\.email\}/);
    assert.doesNotMatch(form, /required=\{online\}/);
    assert.match(read("lib/key-order/copy.ts"), /"E-mail \(pas obligatoire\)"/);
  });

  it("paiement en ligne sans e-mail : adresse technique pour SasPay, seulement pour une commande à livrer", () => {
    const pay = read("lib/checkout/pay.ts");
    assert.match(
      pay,
      /order\.shippingCity && order\.shippingPhone\s*\? placeholderEmail\(order\.shippingPhone\)\s*: null/,
    );
    // La fiche et le journal de la commande ne montrent jamais cette adresse.
    assert.match(pay, /clientEmail \?\? profile\.name/);
    // La page de retour n'annonce aucun lien par e-mail à qui n'en a pas donné.
    const back = read("app/commande/retour/page.tsx");
    assert.match(back, /delivery === "cle-physique" && !order\.profile\.email/);
    assert.match(back, /isOwner \|\| noEmail/);
    assert.match(back, /isPaid && !isOwner && !noEmail/);
  });

  it("la note de la commande dit le jour voulu et le mode, et se relit", () => {
    const base = { city: "Bobo-Dioulasso", wish: { kind: "asap" } as const };
    const note = orderNote({ ...base, mode: "expedition", payment: "online" });
    assert.equal(
      note,
      "Livraison souhaitée : le plus tôt possible.\nMode : Expédition vers Bobo-Dioulasso, paiement en ligne.",
    );
    assert.equal(
      modeFromNote(note),
      "Expédition vers Bobo-Dioulasso, paiement en ligne",
    );
    assert.equal(
      modeLabel({
        city: "Ouagadougou",
        mode: "livraison",
        payment: "delivery",
      }),
      "Livraison à Ouagadougou, paiement à la livraison",
    );
    assert.equal(keyNoteSummary(`${note}\nRappeler jeudi`), note);
    assert.equal(keyNoteSummary("Rappeler jeudi"), null);
  });

  it("l'action : la page de paiement n'est ouverte que pour le paiement en ligne, l'ancienne session est fermée sinon", () => {
    const body = read("lib/actions/key-order.ts");
    const online = body.slice(body.indexOf("} else {\n      const order"));
    assert.match(online, /openOnlinePayment\(\{/);
    const delivery = body.slice(
      body.indexOf('if (input.payment === "delivery")'),
      body.indexOf("} else {\n      const order"),
    );
    assert.doesNotMatch(delivery, /openOnlinePayment/);
    assert.match(delivery, /cancelSaspaySession\(saved\.staleSessionId\)/);
    assert.match(
      body,
      /if \(error instanceof CheckoutError\) return \{ error: error\.message \}/,
    );
    assert.match(
      body,
      /channel: input\.payment === "online" \? "BOUTIQUE" : "WHATSAPP"/,
    );
  });

  it("l'e-mail à l'équipe au paiement rappelle le jour voulu et le mode", () => {
    assert.match(
      read("lib/orders.ts"),
      /note: keyNoteSummary\(order\.internalNote\) \?\? undefined/,
    );
  });

  it("le retour de paiement ne promet pas « 24 à 48 h » pour une clé expédiée hors Ouagadougou", () => {
    const page = read("app/commande/retour/page.tsx");
    assert.match(page, /!isOuagadougou\(order\.shippingCity\)/);
    assert.match(page, /est expédiée gratuitement/);
  });
});

describe("gare (autres villes) et position (Ouagadougou)", () => {
  const bobo = { city: "Bobo-Dioulasso", email: "awa@exemple.com" };

  it("hors Ouagadougou : aucun lieu demandé, la gare choisie devient l'adresse d'expédition", () => {
    const result = parse({ ...bobo, address: "", station: "TSR" });
    assert.ok(result.success);
    assert.equal(result.data.address, "Gare de préférence : TSR");
  });

  it("sans choix, ou avec un choix inconnu : « sans préférence »", () => {
    for (const station of ["", STATION_ANY, "Compagnie inventée"]) {
      const result = parse({ ...bobo, station });
      assert.ok(result.success, station);
      assert.equal(
        result.data.address,
        "Gare de préférence : sans préférence",
        station,
      );
    }
    assert.equal(
      stationLine(undefined, undefined),
      "Gare de préférence : sans préférence",
    );
    for (const name of BF_STATIONS) assert.ok(STATION_CHOICES.includes(name));
    for (const named of ["TSR", "STAF", "SBTA", "Saramaya"]) {
      assert.ok(STATION_CHOICES.includes(named), named);
    }
  });

  it("« Autre gare » demande son nom", () => {
    const missing = parse({ ...bobo, station: STATION_OTHER });
    assert.ok(!missing.success);
    assert.ok(missing.error.issues.some((i) => i.path[0] === "station"));
    const named = parse({
      ...bobo,
      station: STATION_OTHER,
      otherStation: "  Elitis   Express ",
    });
    assert.ok(named.success);
    assert.equal(named.data.address, "Gare de préférence : Elitis Express");
  });

  it("à Ouagadougou la gare est ignorée et le lieu reste obligatoire", () => {
    const result = parse({ station: "TSR" });
    assert.ok(result.success);
    assert.equal(result.data.address, "Cissin, près de la station");
    const missing = parse({ address: "" });
    assert.ok(!missing.success);
    assert.ok(missing.error.issues.some((i) => i.path[0] === "address"));
  });

  it("la position s'ajoute au lieu, à Ouagadougou seulement, et se relit en lien de carte", () => {
    const result = parse({ position: "12.371400,-1.519700" });
    assert.ok(result.success);
    assert.equal(
      result.data.address,
      "Cissin, près de la station\nPosition GPS : https://www.google.com/maps?q=12.371400,-1.519700",
    );
    assert.deepEqual(splitAddress(result.data.address), {
      text: "Cissin, près de la station",
      map: "https://www.google.com/maps?q=12.371400,-1.519700",
    });
    const shipped = parse({
      ...bobo,
      station: "STAF",
      position: "12.371400,-1.519700",
    });
    assert.ok(shipped.success);
    assert.equal(shipped.data.address, "Gare de préférence : STAF");
  });

  it("une position inutilisable est ignorée sans bloquer la commande", () => {
    for (const position of [
      "48.856600,2.352200",
      "0,0",
      "abc",
      "12.37",
      "12.37,-1.51,9",
      "",
    ]) {
      assert.equal(parsePosition(position), null, position);
      assert.equal(addressWithPosition("Cissin", position), "Cissin", position);
      assert.equal(parse({ position }).success, true, position);
    }
  });

  it("un lien tapé par un client n'est jamais rendu cliquable", () => {
    for (const typed of [
      "Cissin\nPosition GPS : https://exemple.com/piege",
      "Position GPS : https://www.google.com/maps?q=12.3,-1.5&x=1",
    ]) {
      assert.equal(splitAddress(typed).map, null, typed);
    }
    assert.deepEqual(splitAddress(null), { text: "", map: null });
  });

  it("e-mail au client : livraison à Ouagadougou, expédition (sans délai promis) ailleurs", () => {
    const home = afterPaymentSentence("cle-physique", {
      city: "Ouagadougou",
      address: addressWithPosition("Cissin", "12.371400,-1.519700"),
    });
    assert.match(home, /livrée gratuitement sous 24 à 48 h/);
    assert.doesNotMatch(home, /google/);
    const shipped = afterPaymentSentence("cle-physique", {
      city: "Bobo-Dioulasso",
      address: "Gare de préférence : TSR",
    });
    assert.match(shipped, /expédiée gratuitement vers Bobo-Dioulasso/);
    assert.match(shipped, /Gare de préférence : TSR/);
    assert.doesNotMatch(shipped, /24 à 48/);
  });
});

describe("relance d'une clé à payer à la livraison", () => {
  const order = {
    status: "EN_ATTENTE",
    channel: "WHATSAPP",
    quantity: 1,
    profile: { name: "Awa Ouédraogo", email: null },
    product: {
      name: "Clé de Formations Complètes",
      slug: "cle-formations-completes",
    },
  };

  it("on confirme la livraison, on ne réclame pas un « paiement oublié »", () => {
    const message = reminderMessageForOrder(order, {
      delivery: "cle-physique",
    });
    assert.match(
      message,
      /Il nous reste à confirmer ensemble la livraison et le paiement/,
    );
    assert.doesNotMatch(message, /pas encore finalisé le paiement/);
    assert.doesNotMatch(message, /\/commande\//);
  });

  it("les autres commandes gardent leur message habituel", () => {
    const pack = reminderMessageForOrder(
      { ...order, product: { name: "Pack", slug: "pack" } },
      { delivery: "licence-edn" },
    );
    assert.match(pack, /Vous n'avez pas encore finalisé le paiement/);
    const online = reminderMessageForOrder(
      { ...order, channel: "BOUTIQUE" },
      { delivery: "cle-physique" },
    );
    assert.match(online, /Finaliser le paiement : /);
    assert.match(online, /Vous n'avez pas encore finalisé le paiement/);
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

  it("la clé se commande de partout par son lien ; un produit introuvable est refusé", () => {
    assert.match(body, /const country = await getVisitorCountry\(\)/);
    assert.match(body, /isOrderableByLink\(product, country\)/);
    assert.match(body, /return \{ error: NOT_AVAILABLE \}/);
    // Le pays sert à la page de paiement, jamais à refuser la commande.
    assert.doesNotMatch(body, /isProductAvailable/);
    assert.match(
      read("lib/actions/order.ts"),
      /isOrderableByLink\(catalogProduct, visitorCountry\)/,
    );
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
    assert.match(body, /note: orderNote\(input\)/);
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
      "app/cle-formations-completes/commander/page.tsx",
      "lib/key-order/copy.ts",
      "components/key/key-order-form.tsx",
    ]) {
      assert.doesNotMatch(read(file), /\b(12|25)[  .]?000\b/, file);
    }
  });

  it("la même page pour tous ; non indexée hors Burkina", () => {
    const page = read("app/cle-formations-completes/page.tsx");
    assert.doesNotMatch(page, /canOrder/);
    assert.match(page, /robots: abroad/);
  });

  it("« Je commande » ouvre la page du formulaire : plus de formulaire ni de saut en bas de page", () => {
    const page = read("app/cle-formations-completes/page.tsx");
    assert.doesNotMatch(page, /<KeyOrderForm/);
    assert.doesNotMatch(page, /href="#commander"/);
    // Quatre boutons et la barre collée : chargement complet (la position y est alors autorisée).
    assert.equal(page.match(/<a href=\{KEY_ORDER_PATH\}>/g)?.length, 4);
    assert.match(page, /href=\{KEY_ORDER_PATH\}\s+reload/);
    assert.match(page, /id="commander"/);

    const order = read("app/cle-formations-completes/commander/page.tsx");
    assert.match(order, /<KeyOrderForm/);
    assert.match(order, /export const dynamic = "force-dynamic"/);
    assert.match(order, /robots: \{ index: false, follow: false \}/);
    assert.equal(KEY_ORDER_PATH, "/cle-formations-completes/commander");
    assert.equal(isFocusPath(KEY_ORDER_PATH), true);
    assert.equal(isFocusPath("/cle-formations-completes/merci"), false);
  });

  it("l'ancien formulaire /commande de cette clé mène à la même page (relances, espace client)", () => {
    assert.match(
      read("app/commande/[slug]/page.tsx"),
      /if \(product\.slug === KEY_SLUG\) redirect\(KEY_ORDER_PATH\)/,
    );
  });

  it("la position n'est autorisée que sur la page du formulaire", () => {
    const config = read("next.config.ts");
    assert.equal(config.match(/geolocation=\(self\)/g)?.length, 1);
    assert.equal(config.match(/geolocation=\(\)/g)?.length, 1);
    const route = config.indexOf(`source: "${KEY_ORDER_PATH}"`);
    // La règle la plus précise est écrite APRÈS la règle générale : c'est elle qui l'emporte.
    assert.ok(route > config.indexOf("geolocation=()"));
    assert.ok(config.indexOf("geolocation=(self)") > route);
  });

  it("le site est fait pour le Burkina : aucune mention de l'étranger ni d'un proche", () => {
    for (const file of [
      "lib/key-order/copy.ts",
      "app/cle-formations-completes/page.tsx",
      "app/cle-formations-completes/commander/page.tsx",
      "components/key/key-order-form.tsx",
      "components/key/position-button.tsx",
      "app/commande/[slug]/order-form.tsx",
    ]) {
      assert.doesNotMatch(
        read(file),
        /à l'étranger|depuis l'étranger|hors du Burkina Faso \?|un proche/i,
        file,
      );
    }
  });

  it("par son lien, une clé se commande de partout, sans être listée hors Burkina", () => {
    for (const key of KEYS) {
      assert.equal(isOrderableByLink(key, "FR"), true, key.slug);
      assert.equal(isOrderableByLink(key, null), true, key.slug);
      assert.equal(isProductAvailable(key, "FR"), false, key.slug);
    }
    const restricted = {
      restrictedTo: ["BF"],
      delivery: "numerique" as const,
    };
    assert.equal(isOrderableByLink(restricted, "FR"), false);
    assert.equal(isOrderableByLink(restricted, "BF"), true);
  });

  it("l'affiche et la photo de la clé sont droites", () => {
    const page = read("app/cle-formations-completes/page.tsx");
    assert.doesNotMatch(page, /rotate-\[|mix-blend-multiply|mask-image/);
  });

  it("formulaire des autres clés : un numéro burkinabè à 8 chiffres est accepté", () => {
    assert.match(read("lib/actions/order.ts"), /withBurkinaCode\(/);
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

  it("Excel avancé est mis en avant, avec ce que la personne y gagne", () => {
    assert.match(COPY.HERO.title, /^Excel avancé/);
    const gains = JSON.stringify(COPY.EXCEL);
    for (const pattern of [
      /tableaux de bord/i,
      /croisés dynamiques/i,
      /calculs/i,
      /tâtonner/i,
    ]) {
      assert.match(gains, pattern);
    }
    // Chaque formation est écrite comme un gain pour la personne, pas comme une description.
    for (const [name, text] of Object.entries(COPY.MODULE_OUTCOMES)) {
      assert.match(text, /^(Vous|Vos) /, name);
    }
  });

  it("aucune promesse de revenu", () => {
    assert.doesNotMatch(all, /gagne(z|r)? de l'argent|milliers|millions/i);
  });

  it("chaque formation du catalogue a sa phrase « ce que vous gagnez » et sa pastille", () => {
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

  it("les images des formations existent et restent légères (connexions lentes)", () => {
    const logos = Object.values(COPY.MODULE_TILES).flatMap((tile) =>
      tile.image ? [tile.image] : [],
    );
    assert.equal(logos.length, 8);
    for (const src of [...logos, COPY.EXCEL.banner]) {
      assert.ok(fs.statSync(`public${src}`).size < 30_000, src);
    }
  });

  it("aucune attestation ni « haute définition » promise pour cette clé (demande du propriétaire)", () => {
    const product = KEYS.find(
      (item) => item.slug === "cle-formations-completes",
    );
    assert.ok(product);
    const published = JSON.stringify([
      product,
      COPY.WHY,
      COPY.BOX,
      COPY.KNOW,
      COPY.PAGE_FAQ,
      COPY.MODULE_OUTCOMES,
      COPY.EXCEL,
      COPY.SOLUTION,
      COPY.STEPS,
      COPY.HERO,
      COPY.FINAL,
    ]);
    assert.doesNotMatch(published, /attestation|haute définition|\bHD\b/i);
  });

  it("les chiffres du propriétaire : plus de 1 700 clients, 100 livres, aucune mention du téléphone", () => {
    assert.equal(COPY.CLIENTS_CLAIM, "1 700+");
    assert.ok(
      COPY.STATS.some(
        (stat) => stat.value === "+100" && /livres/.test(stat.label),
      ),
    );
    assert.ok(COPY.BOX.items.includes("+100 livres PDF pour entreprendre"));
    assert.doesNotMatch(all, /OTG/);
    assert.doesNotMatch(
      JSON.stringify([COPY.KNOW, COPY.PAGE_FAQ, COPY.MODULE_OUTCOMES]),
      /OTG|t[ée]l[ée]phone/i,
    );
    assert.doesNotMatch(all, /Plus de 100|100\+/);
  });

  it("le paiement : la page et la FAQ disent la règle (Ouagadougou : livraison ; ailleurs : expédition après paiement en ligne)", () => {
    const faq = COPY.PAGE_FAQ.map((item) => item.answer).join(" ");
    assert.match(faq, /À Ouagadougou[^.]*livrons/);
    assert.match(faq, /autres villes[^.]*expédions/);
    assert.match(faq, /payer à la livraison/);
    assert.match(faq, /en ligne avant l'expédition/);
    // Aucun délai promis pour l'expédition : il est donné sur WhatsApp.
    assert.match(faq, /nous vous indiquons le délai sur WhatsApp/);
    const page = read("app/cle-formations-completes/page.tsx");
    assert.doesNotMatch(page, /Payer en ligne<\/Link>/);
  });

  it("FAQ : les questions de la page remplacent celles de la fiche, sans doublon (espaces insécables compris)", () => {
    const nbsp = "\u00a0";
    const catalog = [
      {
        question: `Comment se passe la livraison${nbsp}?`,
        answer: "ancienne réponse",
      },
      { question: "Comment puis-je payer ?", answer: "ancienne réponse" },
      {
        question: "Combien de temps ai-je accès au contenu ?",
        answer: "à vie",
      },
    ];
    const page = [
      { question: "Comment se passe la livraison ?", answer: "nouvelle" },
      { question: "Comment puis-je payer ?", answer: "nouvelle" },
      { question: "Puis-je choisir le jour ?", answer: "oui" },
      { question: "Hors du Burkina ?", answer: "non" },
    ];
    const merged = mergeFaq(catalog, page);
    assert.deepEqual(
      merged.map((item) => item.question.replace(nbsp, " ")),
      [
        "Comment se passe la livraison ?",
        "Comment puis-je payer ?",
        "Puis-je choisir le jour ?",
        "Combien de temps ai-je accès au contenu ?",
        "Hors du Burkina ?",
      ],
    );
    assert.ok(merged.every((item) => item.answer !== "ancienne réponse"));
    // La vraie FAQ de la fiche et celle de la page n'ont aucun intitulé en double.
    const real = KEYS.find((key) => key.slug === "cle-formations-completes");
    assert.ok(real);
    const titles = mergeFaq(real.faq, COPY.PAGE_FAQ).map(
      (item) => item.question,
    );
    assert.equal(new Set(titles).size, titles.length);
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

describe("avis des clients de la clé", () => {
  it("vrais commentaires : noms abrégés, aucun numéro, aucune promesse retirée de la page", () => {
    assert.ok(REVIEWS.length >= 10);
    assert.equal(
      new Set(REVIEWS.map((review) => review.name)).size,
      REVIEWS.length,
    );
    for (const review of REVIEWS) {
      assert.match(review.name, /^\p{Lu}[\p{L}'-]+ \p{Lu}\.$/u, review.name);
      assert.doesNotMatch(
        review.text,
        /\d{6,}|attestation|\bHD\b/i,
        review.name,
      );
    }
  });

  it("affichés sur la page de vente et sous le formulaire", () => {
    assert.match(read("app/cle-formations-completes/page.tsx"), /<KeyReviews/);
    assert.match(
      read("app/cle-formations-completes/commander/page.tsx"),
      /<KeyReviews/,
    );
  });

  it("les deux reçus d'expédition existent et restent légers", () => {
    for (const shipment of SHIPMENTS) {
      assert.ok(
        fs.statSync(`public${shipment.image}`).size < 30_000,
        shipment.image,
      );
    }
  });
});
