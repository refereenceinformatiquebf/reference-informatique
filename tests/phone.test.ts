/**
 * Tests des numéros de téléphone : l'indicatif pays que le client retape dans
 * un champ qui l'ajoute déjà ne doit jamais être doublé (WhatsApp répondrait
 * « ce numéro n'existe pas »). Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canonicalPhone,
  displayPhone,
  parseTypedPhone,
  whatsappDigits,
} from "../lib/phone";
import { whatsappLinkTo } from "../lib/site";
import { buyerSchema } from "../lib/validations/order";

describe("chiffres WhatsApp d'un numéro", () => {
  it("laisse un numéro correct tel quel, espaces ignorés", () => {
    assert.equal(whatsappDigits("+226 70123456"), "22670123456");
    assert.equal(whatsappDigits("+226 70 12 34 56"), "22670123456");
    assert.equal(whatsappDigits("+22670123456"), "22670123456");
    assert.equal(whatsappDigits("+225 0707070707"), "2250707070707");
    assert.equal(whatsappDigits("+221 771234567"), "221771234567");
    assert.equal(whatsappDigits("+229 0155123456"), "2290155123456");
  });

  it("retire l'indicatif retapé par le client, quel que soit le pays", () => {
    assert.equal(whatsappDigits("+226 +22670123456"), "22670123456");
    assert.equal(whatsappDigits("+226 22670123456"), "22670123456");
    assert.equal(whatsappDigits("+226 226 70123456"), "22670123456");
    assert.equal(whatsappDigits("+225 225 0707070707"), "2250707070707");
    assert.equal(whatsappDigits("+221 +221 771234567"), "221771234567");
    assert.equal(whatsappDigits("+237 237677123456"), "237677123456");
    assert.equal(whatsappDigits("+223 +223 76123456"), "22376123456");
  });

  it("garde l'indicatif tapé par le client quand c'est celui d'un autre pays", () => {
    assert.equal(whatsappDigits("+226 +2250707070707"), "2250707070707");
    assert.equal(whatsappDigits("+226 2250707070707"), "2250707070707");
    assert.equal(whatsappDigits("+226 +221771234567"), "221771234567");
  });

  it("accepte « 00 » à la place de « + » et ignore les lettres", () => {
    assert.equal(whatsappDigits("00226 70123456"), "22670123456");
    assert.equal(whatsappDigits("+226 BF70123456"), "22670123456");
  });

  it("complète un numéro sans indicatif avec le pays du client, sinon le Burkina Faso", () => {
    assert.equal(whatsappDigits("70123456"), "22670123456");
    assert.equal(whatsappDigits("70123456", "Mali"), "22370123456");
    assert.equal(
      whatsappDigits("0707070707", "Côte d'Ivoire"),
      "2250707070707",
    );
    assert.equal(whatsappDigits("0707070707"), "0707070707");
  });

  it("n'abîme pas un numéro d'un autre continent", () => {
    assert.equal(whatsappDigits("+33 6 12 34 56 78"), "33612345678");
    assert.equal(whatsappDigits("+27 82 123 4567"), "27821234567");
    assert.equal(whatsappDigits("+212 612345678"), "212612345678");
  });

  it("refuse un numéro inutilisable", () => {
    assert.equal(whatsappDigits(null), null);
    assert.equal(whatsappDigits(""), null);
    assert.equal(whatsappDigits("123"), null);
  });

  it("construit le lien wa.me sans indicatif doublé", () => {
    assert.equal(
      whatsappLinkTo("+226 +226 70123456"),
      "https://wa.me/22670123456",
    );
    assert.equal(
      whatsappLinkTo("+226 226 70123456", "Bonjour"),
      "https://wa.me/22670123456?text=Bonjour",
    );
  });
});

describe("numéro rangé et affiché", () => {
  it("range « +indicatif numéro » sans indicatif répété", () => {
    assert.equal(canonicalPhone("+226 70 12 34 56"), "+226 70123456");
    assert.equal(canonicalPhone("+226 +226 70123456"), "+226 70123456");
    assert.equal(canonicalPhone("+226 +2250707070707"), "+225 0707070707");
    assert.equal(canonicalPhone("+226 22670123456"), "+226 70123456");
    assert.equal(canonicalPhone("+33 6 12 34 56 78"), "+33612345678");
    assert.equal(canonicalPhone("+27 82 123 4567"), "+27821234567");
    assert.equal(canonicalPhone("70123456"), "70123456");
    assert.equal(canonicalPhone("  "), "");
  });

  it("est idempotent", () => {
    for (const raw of [
      "+226 +226 70123456",
      "+226 226 70123456",
      "+225 0707070707",
      "+33 6 12 34 56 78",
    ]) {
      assert.equal(canonicalPhone(canonicalPhone(raw)), canonicalPhone(raw));
    }
  });

  it("affiche un numéro burkinabè par paires", () => {
    const nbsp = String.fromCharCode(160);
    assert.equal(
      displayPhone("+226 +226 70123456"),
      `+226${nbsp}70${nbsp}12${nbsp}34${nbsp}56`,
    );
    assert.equal(displayPhone(null), "");
  });

  it("est appliqué à l'enregistrement d'une commande", () => {
    const parsed = buyerSchema.parse({
      name: "Awa Traoré",
      email: "awa@exemple.com",
      phone: "+226 +226 70 12 34 56",
    });
    assert.equal(parsed.phone, "+226 70123456");
  });
});

describe("saisie dans le champ numéro", () => {
  it("retire l'indicatif retapé et bascule le pays si besoin", () => {
    assert.deepEqual(parseTypedPhone("Burkina Faso", "+226 70 12 34 56"), {
      country: "Burkina Faso",
      local: "70123456",
    });
    assert.deepEqual(parseTypedPhone("Burkina Faso", "+225 07 07 07 07 07"), {
      country: "Côte d'Ivoire",
      local: "0707070707",
    });
    assert.deepEqual(parseTypedPhone("Burkina Faso", "2250707070707"), {
      country: "Côte d'Ivoire",
      local: "0707070707",
    });
    assert.deepEqual(parseTypedPhone("Burkina Faso", "22670123456"), {
      country: "Burkina Faso",
      local: "70123456",
    });
    assert.deepEqual(parseTypedPhone("Sénégal", "00221 77 123 45 67"), {
      country: "Sénégal",
      local: "771234567",
    });
  });

  it("laisse tranquille une saisie locale ou en cours", () => {
    for (const typed of [
      "",
      "7",
      "70 12 34 56",
      "0707070707",
      "+",
      "+22",
      "+2",
    ]) {
      assert.deepEqual(parseTypedPhone("Burkina Faso", typed), {
        country: "Burkina Faso",
        local: typed,
      });
    }
  });

  it("passe en « Autre » pour l'indicatif d'un pays hors liste", () => {
    assert.deepEqual(parseTypedPhone("Burkina Faso", "+33 6 12 34 56 78"), {
      country: "Autre",
      local: "+33612345678",
    });
  });
});
