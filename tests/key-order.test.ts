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
import { dialCountryFor } from "../lib/phone";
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
  parseBuyerPhone,
  parseRecipient,
  recipientFromNote,
  withRecipientNote,
  wishFromNote,
  wishLabel,
  wishNote,
} from "../lib/key-order/rules";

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
      phone: "+226 70123456",
      recipient: null,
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

  it("l'e-mail devient obligatoire dès que le paiement est en ligne (page de paiement et reçu)", () => {
    const expedition = parse({ city: "Bobo-Dioulasso" });
    assert.equal(expedition.success, false);
    assert.ok(
      !expedition.success &&
        expedition.error.issues.some((i) => i.path[0] === "email"),
    );
    assert.equal(parse({ pay: "online" }).success, false);
    assert.equal(parse({ pay: "delivery" }).success, true);
    assert.equal(
      parse({ city: "Bobo-Dioulasso", email: "awa@exemple.com" }).success,
      true,
    );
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
      "lib/key-order/copy.ts",
      "components/key/key-order-form.tsx",
    ]) {
      assert.doesNotMatch(read(file), /\b(12|25)[  .]?000\b/, file);
    }
  });

  it("le formulaire est montré à tous ; hors Burkina : page non indexée et « pour un proche »", () => {
    const page = read("app/cle-formations-completes/page.tsx");
    assert.doesNotMatch(page, /canOrder/);
    assert.match(page, /<KeyOrderForm[\s\S]*abroad=\{abroad\}/);
    assert.match(page, /dialCountry=\{dialCountryFor\(country\)\}/);
    assert.match(page, /DIASPORA\.title/);
    assert.match(page, /robots: abroad/);
  });

  it("la fiche et la clé sont droites : ni rotation de l'affiche, ni fondu sur la photo", () => {
    const page = read("app/cle-formations-completes/page.tsx");
    assert.doesNotMatch(page, /rotate-\[|mix-blend-multiply|mask-image/);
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

describe("commander pour un proche, depuis l'étranger", () => {
  const abroad = {
    phone: "+33 6 12 34 56 78",
    email: "diaspora@exemple.com",
    recipientName: "Issa Sawadogo",
    recipientPhone: "76 11 22 33",
  };

  it("le numéro de l'acheteur : burkinabè rangé comme partout, ou étranger avec indicatif", () => {
    assert.equal(parseBuyerPhone("70 12 34 56"), "+226 70123456");
    assert.equal(parseBuyerPhone("+226 70123456"), "+226 70123456");
    assert.equal(parseBuyerPhone("+33 6 12 34 56 78"), "+33612345678");
    assert.equal(parseBuyerPhone("0033612345678"), "+33612345678");
    assert.equal(parseBuyerPhone("+225 0701234567"), "+225 0701234567");
    // Sans indicatif, un numéro qui n'a pas 8 chiffres est ambigu ; un +226 tronqué est une faute.
    for (const bad of ["", "06 12 34 56 78", "+226 7012345", "+33 12", "+1"]) {
      assert.equal(parseBuyerPhone(bad), null, bad);
    }
  });

  it("depuis l'étranger : le nom et le numéro burkinabè du proche sont obligatoires", () => {
    const missing = parse({
      phone: abroad.phone,
      email: abroad.email,
    });
    assert.ok(!missing.success);
    assert.deepEqual(
      missing.error.issues.map((issue) => issue.path[0]).sort(),
      ["recipientName", "recipientPhone"],
    );
    assert.equal(
      parse({ ...abroad, recipientPhone: "+33 612345678" }).success,
      false,
    );
  });

  it("depuis l'étranger : payé en ligne même à Ouagadougou, avec e-mail obligatoire", () => {
    for (const pay of ["delivery", "online", undefined]) {
      const result = parse({ ...abroad, ...(pay ? { pay } : {}) });
      assert.ok(result.success, String(pay));
      assert.equal(result.data.payment, "online", String(pay));
      assert.equal(result.data.mode, "livraison");
      assert.deepEqual(result.data.recipient, {
        name: "Issa Sawadogo",
        phone: "+226 76112233",
      });
      assert.equal(result.data.phone, "+33612345678");
    }
    assert.equal(parse({ ...abroad, email: "" }).success, false);
  });

  it("au Burkina, « pour un proche » : mêmes champs, et le paiement à la livraison reste possible à Ouagadougou", () => {
    const result = parse({
      forWhom: "relative",
      recipientName: "Mariam  Kaboré\n(maman)",
      recipientPhone: "65 00 11 22",
    });
    assert.ok(result.success);
    assert.equal(result.data.payment, "delivery");
    // Un nom ne coupe jamais la note de la commande en plusieurs lignes.
    assert.deepEqual(result.data.recipient, {
      name: "Mariam Kaboré (maman)",
      phone: "+226 65001122",
    });
    assert.equal(parse({ forWhom: "relative" }).success, false);
    const me = parse({ recipientName: "Ignoré", recipientPhone: "65001122" });
    assert.ok(me.success);
    assert.equal(me.data.recipient, null);
  });

  it("la personne qui reçoit s'écrit dans la note, se relit et suit l'e-mail à l'équipe", () => {
    const recipient = { name: "Issa Sawadogo, fils", phone: "+226 76112233" };
    const note = orderNote({
      city: "Koudougou",
      wish: { kind: "asap" },
      mode: "expedition",
      payment: "online",
      recipient,
    });
    assert.ok(
      note.endsWith("\nDestinataire : Issa Sawadogo, fils, +226 76112233."),
    );
    assert.deepEqual(recipientFromNote(note), recipient);
    assert.equal(keyNoteSummary(`${note}\nRappeler jeudi`), note);
    assert.equal(recipientFromNote("Rappeler jeudi"), null);

    // Mise à jour d'une note existante : les lignes de l'équipe sont gardées.
    const other = { name: "Awa", phone: "+226 70000000" };
    assert.equal(
      withRecipientNote("Rappeler jeudi\nDestinataire : X, +226 1.", other),
      "Rappeler jeudi\nDestinataire : Awa, +226 70000000.",
    );
    assert.equal(
      withRecipientNote("Destinataire : Awa, +226 70000000.", null),
      null,
    );
    assert.equal(withRecipientNote(null, null), null);
    assert.equal(parseRecipient("", "").ok, false);
  });

  it("par son lien, une clé se commande de partout ; les autres produits réservés restent fermés", () => {
    for (const key of KEYS) {
      assert.equal(isOrderableByLink(key, "FR"), true, key.slug);
      assert.equal(isOrderableByLink(key, null), true, key.slug);
      // Mais elle reste absente des listes hors du Burkina Faso.
      assert.equal(isProductAvailable(key, "FR"), false, key.slug);
    }
    const restricted = {
      restrictedTo: ["BF"],
      delivery: "numerique" as const,
    };
    assert.equal(isOrderableByLink(restricted, "FR"), false);
    assert.equal(isOrderableByLink(restricted, "BF"), true);
  });

  it("l'indicatif présélectionné suit le pays du visiteur", () => {
    assert.equal(dialCountryFor("CI"), "Côte d'Ivoire");
    assert.equal(dialCountryFor("FR"), "Autre");
    assert.equal(dialCountryFor("BF"), "Burkina Faso");
    assert.equal(dialCountryFor(null), "Burkina Faso");
  });

  it("le formulaire des autres clés demande aussi le proche, et le serveur l'exige", () => {
    const action = read("lib/actions/order.ts");
    assert.match(action, /isOrderableByLink\(catalogProduct, visitorCountry\)/);
    assert.match(action, /!isBurkinaNumber\(buyer\.phone\)/);
    assert.match(action, /phone: recipient\.phone/);
    const form = read("app/commande/[slug]/order-form.tsx");
    assert.match(form, /name="recipientName"/);
    assert.match(form, /name="recipientPhone"/);
  });

  it("le payeur est prévenu sur SON numéro, pas sur celui du proche", () => {
    assert.match(
      read("lib/checkout/pay.ts"),
      /phone: profile\.phone \?\? order\.shippingPhone/,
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

  it("les chiffres du propriétaire : plus de 1 700 clients, 100 livres, aucune mention du téléphone", () => {
    assert.equal(COPY.CLIENTS_CLAIM, "1 700+");
    assert.ok(
      COPY.STATS.some(
        (stat) => stat.value === "100" && /livres/.test(stat.label),
      ),
    );
    assert.ok(COPY.BOX.items.includes("100 livres PDF pour entreprendre"));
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
