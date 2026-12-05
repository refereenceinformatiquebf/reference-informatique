/**
 * Choix du fournisseur d'envoi des emails (Resend en priorité, Brevo en repli)
 * et lecture de la réponse de Resend par le contrôle de santé de l'admin.
 * Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EMAIL_PROVIDER_NAMES,
  activeEmailProvider,
  interpretResendDomains,
} from "../lib/email/provider";

describe("fournisseur d'envoi des emails", () => {
  it("choisit Resend dès que sa clé existe, même si Brevo est aussi configuré", () => {
    assert.equal(activeEmailProvider({ RESEND_API_KEY: "re_x" }), "resend");
    assert.equal(
      activeEmailProvider({ RESEND_API_KEY: "re_x", BREVO_API_KEY: "xkeysib" }),
      "resend",
    );
  });

  it("ne se rabat sur Brevo que sans clé Resend", () => {
    assert.equal(activeEmailProvider({ BREVO_API_KEY: "xkeysib" }), "brevo");
    assert.equal(
      activeEmailProvider({ RESEND_API_KEY: "", BREVO_API_KEY: "xkeysib" }),
      "brevo",
    );
  });

  it("n'envoie rien sans aucune clé", () => {
    assert.equal(activeEmailProvider({}), null);
    assert.equal(activeEmailProvider({ RESEND_API_KEY: "" }), null);
  });

  it("nomme les fournisseurs pour l'administration", () => {
    assert.equal(EMAIL_PROVIDER_NAMES.resend, "Resend");
    assert.equal(EMAIL_PROVIDER_NAMES.brevo, "Brevo");
  });
});

describe("état de Resend dans le contrôle de santé", () => {
  const sender = "hello@reference-informatique.com";

  it("valide un domaine d'expédition vérifié", () => {
    const result = interpretResendDomains(
      200,
      { data: [{ name: "Reference-Informatique.com", status: "verified" }] },
      sender,
    );
    assert.equal(result.level, "ok");
    assert.ok(result.detail.includes("vérifié"));
  });

  it("alerte si le domaine n'est pas encore vérifié", () => {
    const result = interpretResendDomains(
      200,
      { data: [{ name: "reference-informatique.com", status: "pending" }] },
      sender,
    );
    assert.equal(result.level, "warning");
    assert.ok(result.detail.includes("pending"));
  });

  it("alerte si le domaine d'expédition est absent de Resend", () => {
    const result = interpretResendDomains(
      200,
      { data: [{ name: "autre-site.com", status: "verified" }] },
      sender,
    );
    assert.equal(result.level, "warning");
    assert.ok(result.detail.includes("reference-informatique.com"));
  });

  it("accepte une clé « envoi seul », qui ne peut pas lister les domaines", () => {
    const result = interpretResendDomains(
      401,
      { name: "restricted_api_key", message: "restricted" },
      sender,
    );
    assert.equal(result.level, "ok");
  });

  it("refuse une clé invalide ou révoquée", () => {
    assert.equal(
      interpretResendDomains(401, { name: "invalid_api_key" }, sender).level,
      "error",
    );
    assert.equal(interpretResendDomains(403, null, sender).level, "error");
  });

  it("reconnaît la réponse réelle de Resend à une clé inconnue (400, pas 401)", () => {
    const result = interpretResendDomains(
      400,
      {
        statusCode: 400,
        message: "API key is invalid",
        name: "validation_error",
      },
      sender,
    );
    assert.equal(result.level, "error");
    assert.ok(result.detail.includes("refuse la clé"));
  });

  it("garde un simple avertissement pour une autre erreur 400", () => {
    assert.equal(
      interpretResendDomains(
        400,
        { name: "validation_error", message: "Invalid parameter" },
        sender,
      ).level,
      "warning",
    );
  });

  it("signale une panne de Resend sans planter sur une réponse illisible", () => {
    assert.equal(interpretResendDomains(500, null, sender).level, "warning");
    assert.equal(
      interpretResendDomains(429, "trop vite", sender).level,
      "warning",
    );
    assert.equal(interpretResendDomains(200, null, sender).level, "warning");
  });
});
