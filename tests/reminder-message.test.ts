/**
 * Tests du message de relance WhatsApp envoyé depuis l'administration
 * (rapport 9h/13h/19h, fiche commande, liste des commandes).
 * Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildPaymentReminderMessage,
  paymentPageUrl,
  productPageUrl,
  reminderMessageForOrder,
} from "../lib/checkout/reminder-message";
import { SITE } from "../lib/site";
import { SUPPORT_WHATSAPP } from "../lib/support";

const base = {
  clientName: "Awa Traoré",
  productName: "Pack Activation Office 2024 Mac à vie",
  clientEmail: "awa@exemple.com",
  payUrl: paymentPageUrl("pack-activation-office-2024-mac-a-vie"),
  delivery: "licence-edn-mac",
} as const;

describe("message de relance de paiement", () => {
  it("contient le nom, le produit, le lien de paiement et l'adresse mail", () => {
    const message = buildPaymentReminderMessage(base);
    assert.ok(message.startsWith("Bonjour Awa Traoré,"));
    assert.ok(
      message.includes(
        "Nous avons bien reçu votre commande du produit : Pack Activation Office 2024 Mac à vie.",
      ),
    );
    assert.ok(message.includes("Vous n'avez pas encore finalisé le paiement."));
    assert.ok(message.includes("Votre commande est prête"));
    assert.ok(
      message.includes(
        `Finaliser le paiement : ${SITE.url}/commande/pack-activation-office-2024-mac-a-vie`,
      ),
    );
    assert.ok(
      message.includes(
        "Votre pack vous sera envoyé sur votre adresse mail : awa@exemple.com.",
      ),
    );
  });

  it("joint la fiche du produit, avant le lien de paiement pour que WhatsApp en tire l'aperçu", () => {
    const message = buildPaymentReminderMessage({
      ...base,
      productUrl: productPageUrl("pack-activation-office-2024-mac-a-vie"),
    });
    const fiche = `Voir la fiche du produit : ${SITE.url}/pack-activation-office-2024-mac-a-vie`;
    assert.ok(message.includes(fiche));
    assert.ok(
      message.indexOf(fiche) < message.indexOf("Finaliser le paiement : "),
    );
    assert.equal(
      message.match(/https?:\/\/\S+/)?.[0],
      `${SITE.url}/pack-activation-office-2024-mac-a-vie`,
    );
  });

  it("n'ajoute pas de ligne « fiche » sans lien de fiche", () => {
    assert.ok(!buildPaymentReminderMessage(base).includes("fiche du produit"));
  });

  it("adresse de la fiche : courte à la racine pour les packs phares, sinon sous /boutique", () => {
    assert.equal(
      productPageUrl("pack-activation-office-2024-mac-a-vie"),
      `${SITE.url}/pack-activation-office-2024-mac-a-vie`,
    );
    assert.equal(
      productPageUrl("pack-excel"),
      `${SITE.url}/boutique/pack-excel`,
    );
  });

  it("n'envoie jamais le lien personnel de suivi, seulement la page publique de commande", () => {
    const message = buildPaymentReminderMessage(base);
    assert.ok(!message.includes("/commande/suivi"));
    assert.ok(!message.includes("token"));
  });

  it("ne cite aucun numéro de téléphone (ni le général, ni l'assistance du pack)", () => {
    const message = buildPaymentReminderMessage(base);
    assert.ok(!message.includes(SITE.whatsapp));
    assert.ok(!message.includes(SUPPORT_WHATSAPP));
  });

  it("annonce la remise selon le mode de livraison", () => {
    const line = (
      delivery: Parameters<typeof buildPaymentReminderMessage>[0]["delivery"],
    ) => buildPaymentReminderMessage({ ...base, delivery });
    assert.ok(line("licence-edn").includes("Votre pack vous sera envoyé"));
    assert.ok(line("cle-physique").includes("clé USB"));
    assert.ok(line("manuel").includes("sur WhatsApp"));
    assert.ok(
      line(undefined).includes(
        "Votre accès vous sera envoyé sur votre adresse mail : awa@exemple.com.",
      ),
    );
  });

  it("reste complet sans adresse mail connue", () => {
    const message = buildPaymentReminderMessage({ ...base, clientEmail: null });
    assert.ok(
      message.includes(
        "Votre pack vous sera envoyé dès que le paiement est confirmé.",
      ),
    );
    assert.ok(!message.includes("adresse mail :"));
  });

  it("sans lien (commande réglée par WhatsApp), invite à répondre au message", () => {
    const message = buildPaymentReminderMessage({ ...base, payUrl: null });
    assert.ok(!message.includes("https://"));
    assert.ok(message.includes("répondez simplement à ce message"));
  });

  it("formule un paiement échoué comme un échec, pas comme un oubli", () => {
    const message = buildPaymentReminderMessage({ ...base, status: "ECHOUE" });
    assert.ok(message.includes("Votre paiement n'a pas abouti."));
    assert.ok(!message.includes("n'avez pas encore finalisé"));
    assert.ok(message.includes("Finaliser le paiement : "));
  });

  it("indique la quantité quand elle dépasse un", () => {
    const message = buildPaymentReminderMessage({ ...base, quantity: 2 });
    assert.ok(message.includes("2 × Pack Activation Office 2024 Mac à vie"));
  });

  it("remplace les espaces insécables du catalogue par des espaces ordinaires", () => {
    const message = buildPaymentReminderMessage({
      ...base,
      productName: "Pack Excel complet",
    });
    assert.ok(message.includes("Pack Excel complet"));
    assert.ok(!/[  ]/.test(message));
  });

  it("salue sans nom plutôt que d'écrire « Bonjour , »", () => {
    assert.ok(
      buildPaymentReminderMessage({ ...base, clientName: "  " }).startsWith(
        "Bonjour,\n",
      ),
    );
  });
});

describe("message de relance d'une commande en base", () => {
  const order = {
    status: "EN_ATTENTE",
    channel: "BOUTIQUE",
    quantity: 1,
    profile: { name: "Awa Traoré", email: "awa@exemple.com" },
    product: { name: "Pack Excel", slug: "pack-excel" },
    service: null,
  };

  it("pointe vers la page de commande du produit", () => {
    const message = reminderMessageForOrder(order, {});
    assert.ok(message.includes(`${SITE.url}/commande/pack-excel`));
    assert.ok(message.includes("awa@exemple.com"));
  });

  it("joint la fiche du produit, en premier lien du message", () => {
    const message = reminderMessageForOrder(order, {});
    assert.ok(
      message.includes(
        `Voir la fiche du produit : ${SITE.url}/boutique/pack-excel`,
      ),
    );
    assert.equal(
      message.match(/https?:\/\/\S+/)?.[0],
      `${SITE.url}/boutique/pack-excel`,
    );
  });

  it("préfère l'adresse résolue côté compte à celle du profil", () => {
    const message = reminderMessageForOrder(
      { ...order, profile: { ...order.profile, email: null } },
      { email: "compte@exemple.com" },
    );
    assert.ok(message.includes("compte@exemple.com"));
  });

  it("sans lien de paiement pour une commande réglée par WhatsApp, mais avec la fiche", () => {
    const message = reminderMessageForOrder(
      { ...order, channel: "WHATSAPP" },
      {},
    );
    assert.ok(!message.includes("/commande/"));
    assert.ok(!message.includes("Finaliser le paiement : "));
    assert.ok(message.includes(`${SITE.url}/boutique/pack-excel`));
    assert.ok(message.includes("répondez simplement à ce message"));
  });

  it("n'ajoute aucun lien à un service", () => {
    const service = reminderMessageForOrder(
      { ...order, product: null, service: { name: "Création de site" } },
      {},
    );
    assert.ok(service.includes("Création de site"));
    assert.ok(!service.includes("https://"));
  });

  it("traite une commande échouée comme un échec", () => {
    const message = reminderMessageForOrder({ ...order, status: "ECHOUE" }, {});
    assert.ok(message.includes("n'a pas abouti"));
  });
});
