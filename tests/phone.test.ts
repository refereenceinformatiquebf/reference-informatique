/**
 * Tests des numéros de téléphone : l'indicatif pays que le client retape dans
 * un champ qui l'ajoute déjà ne doit jamais être doublé (WhatsApp répondrait
 * « ce numéro n'existe pas »). Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AFRICAN_COUNTRIES,
  PHONE_DIAL_CODES,
  canonicalPhone,
  countryFromPhone,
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

describe("pays du sélecteur d'indicatif", () => {
  const index = (name: (typeof AFRICAN_COUNTRIES)[number]) =>
    AFRICAN_COUNTRIES.indexOf(name);

  it("garde le Burkina en tête, « Autre » en dernier et le Niger juste avant", () => {
    assert.equal(AFRICAN_COUNTRIES[0], "Burkina Faso");
    assert.equal(AFRICAN_COUNTRIES.at(-1), "Autre");
    assert.equal(AFRICAN_COUNTRIES.at(-2), "Niger");
  });

  it("monte le Cameroun puis le Bénin avant le Mali", () => {
    assert.ok(index("Cameroun") < index("Bénin"));
    assert.ok(index("Bénin") < index("Mali"));
    assert.ok(index("Cameroun") < index("Niger"));
  });

  it("propose la Guinée, le Congo-Brazzaville, le Gabon et la RD Congo", () => {
    assert.equal(PHONE_DIAL_CODES["Guinée"], "+224");
    assert.equal(PHONE_DIAL_CODES["Congo-Brazzaville"], "+242");
    assert.equal(PHONE_DIAL_CODES["Gabon"], "+241");
    assert.equal(PHONE_DIAL_CODES["RD Congo"], "+243");
    for (const name of ["Congo-Brazzaville", "Gabon", "RD Congo"] as const) {
      assert.ok(index(name) > index("Guinée") && index(name) < index("Niger"));
    }
  });

  it("n'a aucun doublon, ni de pays ni d'indicatif", () => {
    assert.equal(new Set(AFRICAN_COUNTRIES).size, AFRICAN_COUNTRIES.length);
    const codes = Object.values(PHONE_DIAL_CODES);
    assert.equal(new Set(codes).size, codes.length);
  });

  it("reconnaît le pays depuis le numéro rangé", () => {
    assert.equal(countryFromPhone("+242 061234567"), "Congo-Brazzaville");
    assert.equal(countryFromPhone("+241 06123456"), "Gabon");
    assert.equal(countryFromPhone("+243 812345678"), "RD Congo");
    assert.equal(countryFromPhone("+224 621234567"), "Guinée");
    assert.equal(countryFromPhone("+237 677123456"), "Cameroun");
    assert.equal(countryFromPhone("+33 612345678"), "Autre");
    assert.equal(countryFromPhone(""), null);
  });

  it("bascule le sélecteur sur un indicatif retapé des nouveaux pays", () => {
    assert.deepEqual(parseTypedPhone("Burkina Faso", "+242 06 123 45 67"), {
      country: "Congo-Brazzaville",
      local: "061234567",
    });
    assert.deepEqual(parseTypedPhone("Burkina Faso", "00241 06 12 34 56"), {
      country: "Gabon",
      local: "06123456",
    });
    assert.deepEqual(parseTypedPhone("Mali", "+224 621 23 45 67"), {
      country: "Guinée",
      local: "621234567",
    });
  });

  it("ne double jamais l'indicatif des nouveaux pays", () => {
    assert.equal(whatsappDigits("+242 +242 061234567"), "242061234567");
    assert.equal(whatsappDigits("+224 224 621234567"), "224621234567");
    assert.equal(canonicalPhone("+242 +242 06 123 45 67"), "+242 061234567");
  });

  it("complète un numéro sans indicatif avec celui du pays", () => {
    assert.equal(
      whatsappDigits("061234567", "Congo-Brazzaville"),
      "242061234567",
    );
    assert.equal(whatsappDigits("621234567", "Guinée"), "224621234567");
  });
});

describe("numéros de la RD Congo", () => {
  it("retire le 0 de tête que WhatsApp refuse après l'indicatif", () => {
    assert.equal(whatsappDigits("+243 0812345678"), "243812345678");
    assert.equal(whatsappDigits("+243 812345678"), "243812345678");
    assert.equal(whatsappDigits("+243 +243 0812345678"), "243812345678");
    assert.equal(whatsappDigits("00243 0812345678"), "243812345678");
    assert.equal(whatsappDigits("2430812345678"), "243812345678");
    assert.equal(whatsappDigits("0812345678", "RD Congo"), "243812345678");
    assert.equal(whatsappDigits("812345678", "RD Congo"), "243812345678");
  });

  it("range le numéro sans le 0 de tête, de façon stable", () => {
    assert.equal(canonicalPhone("+243 0812345678"), "+243 812345678");
    assert.equal(canonicalPhone("+243 812345678"), "+243 812345678");
    assert.equal(
      canonicalPhone(canonicalPhone("+243 0812345678")),
      "+243 812345678",
    );
  });

  it("est appliqué à l'enregistrement d'une commande", () => {
    const parsed = buyerSchema.parse({
      name: "Patrick Mbala",
      email: "patrick@exemple.com",
      phone: "+243 0812345678",
    });
    assert.equal(parsed.phone, "+243 812345678");
  });

  it("ne touche pas les numéros des autres pays commençant par 0", () => {
    assert.equal(whatsappDigits("+225 0707070707"), "2250707070707");
    assert.equal(whatsappDigits("+229 0155123456"), "2290155123456");
    assert.equal(whatsappDigits("+242 061234567"), "242061234567");
  });
});
