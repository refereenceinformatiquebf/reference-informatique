/**
 * Attestations de participation : codes, dates, validation et PDF. Aucune base de
 * données, aucun envoi. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PDFDocument } from "pdf-lib";
import {
  CODE_ALPHABET,
  extractAttestationCode,
  generateAttestationCode,
  isAttestationCode,
  normalizeAttestationCode,
} from "../lib/attestations/code";
import {
  formatCalendarDate,
  formatPeriod,
  fromIsoDay,
  isIsoDay,
  toIsoDay,
} from "../lib/attestations/dates";
import {
  attestationInputSchema,
  hasUnprintableChars,
  parseTopics,
  type AttestationView,
} from "../lib/attestations/model";
import {
  attestationPdfUrl,
  attestationVerificationUrl,
  generateAttestationPdf,
} from "../lib/attestations/pdf";

const VALID_INPUT = {
  fullName: "Awa Ouédraogo",
  email: "Awa@Exemple.com",
  formation: "Excel de A à Z",
  duration: "20 heures",
  topics: ["Formules", "Tableaux croisés dynamiques"],
  startDate: "2026-09-01",
  endDate: "2026-09-30",
  issuedOn: "2026-10-02",
};

const view = (overrides: Partial<AttestationView> = {}): AttestationView => ({
  code: "RI-2026-K7M3QX",
  fullName: "Awa Ouédraogo",
  formation: "Excel de A à Z",
  duration: "20 heures",
  topics: ["Formules", "Tableaux croisés dynamiques"],
  startDate: "2026-09-01",
  endDate: "2026-09-30",
  issuedOn: "2026-10-02",
  status: "VALIDE",
  ...overrides,
});

describe("code d'attestation", () => {
  it("est bien formé et utilise l'alphabet lisible", () => {
    const code = generateAttestationCode(2026);
    assert.match(code, /^RI-2026-[23456789A-HJKMNP-Z]{6}$/);
    assert.equal(isAttestationCode(code), true);
    for (const char of code.slice(8)) assert.ok(CODE_ALPHABET.includes(char));
  });

  it("n'emploie jamais 0, O, 1, I ni L", () => {
    for (let i = 0; i < 2000; i++) {
      assert.doesNotMatch(generateAttestationCode(2026).slice(8), /[01OIL]/);
    }
  });

  it("ne se répète pas sur 1 000 tirages", () => {
    // 31^6 codes possibles : sur 10 000 tirages une collision arrive environ une fois sur 18 (paradoxe des
    // anniversaires), ce qui rendait ce test instable. En production, une collision est gérée par un nouveau
    // tirage (lib/attestations/server.ts : contrainte d'unicité, 5 essais). Sur 1 000 tirages : environ 1 sur 1 800.
    const seen = new Set<string>();
    for (let i = 0; i < 1_000; i++) seen.add(generateAttestationCode(2026));
    assert.equal(seen.size, 1_000);
  });

  it("n'est pas séquentiel : deux tirages successifs diffèrent largement", () => {
    const first = generateAttestationCode(2026);
    const second = generateAttestationCode(2026);
    assert.notEqual(first, second);
  });

  it("rejette ce qui n'est pas un code", () => {
    for (const bad of [
      "",
      "RI-26-K7M3QX",
      "RI-2026-K7M3Q",
      "LEN-2026-K7M3QX",
      "ri-2026-k7m3qx",
    ]) {
      assert.equal(isAttestationCode(bad), false, bad);
    }
  });
});

describe("saisie tolérante du code", () => {
  const expected = "RI-2026-K7M3QX";
  it("retrouve le code malgré le « N° », la casse, les espaces et les tirets longs", () => {
    for (const typed of [
      "RI-2026-K7M3QX",
      "N° RI-2026-K7M3QX",
      "Code : ri 2026 k7m3qx",
      "RI2026K7M3QX",
      "  RI – 2026 – K7M3QX  ",
      "RI—2026—K7M3QX",
      "ri.2026.k7m3qx",
      "RI 2026 K7M 3QX",
    ]) {
      assert.equal(extractAttestationCode(typed), expected, typed);
    }
  });

  it("retrouve le code dans un lien collé depuis WhatsApp", () => {
    assert.equal(
      extractAttestationCode(
        "https://www.reference-informatique.com/verification/RI-2026-K7M3QX",
      ),
      expected,
    );
  });

  it("décode un segment d'adresse encodé", () => {
    assert.equal(normalizeAttestationCode("RI-2026-K7M3QX"), expected);
    assert.equal(normalizeAttestationCode("ri%202026%20k7m3qx"), expected);
  });

  it("ne confond pas un mot ordinaire avec un code", () => {
    assert.equal(extractAttestationCode("verification"), null);
    assert.equal(extractAttestationCode("référence informatique"), null);
    assert.equal(extractAttestationCode("RI-2026"), null);
    assert.equal(normalizeAttestationCode("%E0%A4%A"), null);
  });
});

describe("dates calendaires", () => {
  it("n'est jamais décalée d'un jour", () => {
    assert.equal(formatCalendarDate("2026-09-20"), "20 septembre 2026");
    assert.equal(
      formatCalendarDate(fromIsoDay("2026-01-01")),
      "1er janvier 2026",
    );
    assert.equal(formatCalendarDate("2026-03-11"), "11 mars 2026");
    assert.equal(formatCalendarDate("2026-03-21"), "21 mars 2026");
    assert.equal(
      formatCalendarDate(fromIsoDay("2026-12-31")),
      "31 décembre 2026",
    );
  });

  it("formate une période, ou un seul jour", () => {
    assert.equal(
      formatPeriod("2026-07-15", "2026-08-15"),
      "du 15 juillet 2026 au 15 août 2026",
    );
    assert.equal(
      formatPeriod("2026-09-20", "2026-09-20"),
      "le 20 septembre 2026",
    );
  });

  it("valide les dates réelles seulement", () => {
    assert.equal(isIsoDay("2026-02-28"), true);
    assert.equal(isIsoDay("2024-02-29"), true);
    assert.equal(isIsoDay("2026-02-30"), false);
    assert.equal(isIsoDay("2026-13-01"), false);
    assert.equal(isIsoDay("20/09/2026"), false);
    assert.equal(isIsoDay(""), false);
  });

  it("fait l'aller-retour Date ↔ texte", () => {
    assert.equal(toIsoDay(fromIsoDay("2026-09-20")), "2026-09-20");
  });
});

describe("validation d'une attestation", () => {
  it("accepte une saisie complète et normalise l'e-mail", () => {
    const parsed = attestationInputSchema.parse(VALID_INPUT);
    assert.equal(parsed.email, "awa@exemple.com");
    assert.equal(parsed.profileId, null);
    assert.equal(parsed.productId, null);
  });

  it("accepte l'absence d'e-mail, de durée et de points abordés", () => {
    const parsed = attestationInputSchema.parse({
      ...VALID_INPUT,
      email: "",
      duration: "",
      topics: [],
    });
    assert.equal(parsed.email, null);
    assert.equal(parsed.duration, null);
    assert.deepEqual(parsed.topics, []);
  });

  it("refuse un nom trop court, une formation vide, un e-mail faux", () => {
    for (const bad of [
      { fullName: "A" },
      { formation: "" },
      { email: "pas-un-mail" },
      { topics: Array.from({ length: 9 }, (_, i) => `Point ${i}`) },
      { startDate: "2026-02-30" },
    ]) {
      assert.equal(
        attestationInputSchema.safeParse({ ...VALID_INPUT, ...bad }).success,
        false,
        JSON.stringify(bad),
      );
    }
  });

  it("refuse une fin avant le début, et une délivrance avant le début", () => {
    assert.equal(
      attestationInputSchema.safeParse({
        ...VALID_INPUT,
        endDate: "2026-08-01",
      }).success,
      false,
    );
    assert.equal(
      attestationInputSchema.safeParse({
        ...VALID_INPUT,
        issuedOn: "2026-08-01",
      }).success,
      false,
    );
  });

  it("accepte une formation d'une seule journée", () => {
    assert.equal(
      attestationInputSchema.safeParse({
        ...VALID_INPUT,
        startDate: "2026-09-20",
        endDate: "2026-09-20",
        issuedOn: "2026-09-20",
      }).success,
      true,
    );
  });

  it("découpe les points abordés, une rubrique par ligne", () => {
    assert.deepEqual(parseTopics(" Formules \n\n  Graphiques \n"), [
      "Formules",
      "Graphiques",
    ]);
  });

  it("repère les caractères que le PDF ne sait pas écrire", () => {
    assert.equal(
      hasUnprintableChars("Awa Ouédraogo — Équipe « Excel »"),
      false,
    );
    assert.equal(hasUnprintableChars("محمد"), true);
    assert.equal(hasUnprintableChars("Ɛ"), true);
    assert.equal(hasUnprintableChars("Ligne 1\nLigne 2"), false);
  });
});

describe("adresses imprimées", () => {
  it("pointent toujours le vrai domaine, jamais localhost", () => {
    assert.equal(
      attestationVerificationUrl("RI-2026-K7M3QX"),
      "https://www.reference-informatique.com/verification/RI-2026-K7M3QX",
    );
    assert.equal(
      attestationPdfUrl("RI-2026-K7M3QX"),
      "https://www.reference-informatique.com/api/attestations/RI-2026-K7M3QX/pdf",
    );
  });
});

async function inspect(buffer: Buffer) {
  assert.equal(buffer.subarray(0, 5).toString("latin1"), "%PDF-");
  const doc = await PDFDocument.load(buffer);
  const [page] = doc.getPages();
  return {
    pages: doc.getPageCount(),
    width: page.getWidth(),
    height: page.getHeight(),
    doc,
  };
}

describe("PDF d'attestation", () => {
  it("produit un PDF valide d'une page A4 paysage", async () => {
    const { pages, width, height, doc } = await inspect(
      await generateAttestationPdf(view()),
    );
    assert.equal(pages, 1);
    assert.ok(width > height, "paysage");
    assert.ok(
      Math.abs(width - 841.89) < 0.5 && Math.abs(height - 595.28) < 0.5,
    );
    assert.match(doc.getTitle() ?? "", /RI-2026-K7M3QX/);
    assert.equal(doc.getAuthor(), "Référence Informatique");
  });

  it("sort sans erreur pour un nom très long et une formation très longue", async () => {
    const buffer = await generateAttestationPdf(
      view({
        fullName:
          "Aminata Fatoumata Rasmata Ouédraogo-Sawadogo épouse Compaoré Bambara",
        formation:
          "Pack de Formations Complètes : Excel, Word, PowerPoint, Access et Intelligence Artificielle (niveau débutant à avancé)",
      }),
    );
    assert.equal((await inspect(buffer)).pages, 1);
  });

  it("sort sans erreur pour des caractères hors WinAnsi (arabe, emojis)", async () => {
    const buffer = await generateAttestationPdf(
      view({
        fullName: "محمد Ɛbɛ 🎓 Traoré",
        formation: "الذكاء الاصطناعي et Excel",
      }),
    );
    assert.equal((await inspect(buffer)).pages, 1);
  });

  it("sort sans points abordés, et avec le maximum de 8", async () => {
    assert.equal(
      (
        await inspect(
          await generateAttestationPdf(view({ topics: [], duration: null })),
        )
      ).pages,
      1,
    );
    const eight = Array.from(
      { length: 8 },
      (_, i) => `Rubrique numéro ${i + 1} du programme`,
    );
    assert.equal(
      (await inspect(await generateAttestationPdf(view({ topics: eight }))))
        .pages,
      1,
    );
  });

  it("tient pour une formation d'une seule journée", async () => {
    const buffer = await generateAttestationPdf(
      view({
        startDate: "2026-09-20",
        endDate: "2026-09-20",
        issuedOn: "2026-09-20",
      }),
    );
    assert.equal((await inspect(buffer)).pages, 1);
  });

  it("reste léger (logo réduit)", async () => {
    const buffer = await generateAttestationPdf(view());
    assert.ok(buffer.length < 150_000, `${buffer.length} octets`);
  });
});
