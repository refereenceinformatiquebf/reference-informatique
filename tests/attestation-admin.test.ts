/**
 * Administration des attestations : propositions du catalogue, e-mail de remise et
 * contrôle des accès. Aucune base, aucun envoi réel. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { attestationOptions } from "../lib/attestations/defaults";
import { MAX_TOPICS } from "../lib/attestations/model";
import { buildAdminNav } from "../lib/admin/nav";

const HELPER = path.join(__dirname, "helpers", "render-email.ts");

/** HTML de l'e-mail, espaces insécables ramenés à des espaces simples. */
function html(template: string, props: Record<string, unknown>): string {
  return execFileSync(
    process.execPath,
    ["--import", "tsx", HELPER, template, JSON.stringify(props)],
    { encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } },
  ).replace(/ |&nbsp;/g, " ");
}

describe("propositions à partir du catalogue", () => {
  const catalog = [
    { slug: "ebook-a", name: "Un livre", kind: "ebook" },
    {
      slug: "excel",
      name: "Excel de A à Z",
      kind: "formation",
      contents: [
        { title: "Formules" },
        { title: " Tableaux croisés " },
        { title: "" },
      ],
    },
    {
      slug: "pack",
      name: "Pack complet",
      kind: "formation",
      contents: Array.from({ length: 12 }, (_, i) => ({
        title: `Thème ${i + 1}`,
      })),
    },
    { slug: "word", name: "Word", kind: "formation" },
  ];
  const options = attestationOptions(catalog);

  it("met les formations avant le reste, par ordre alphabétique", () => {
    assert.deepEqual(
      options.map((option) => option.slug),
      ["excel", "pack", "word", "ebook-a"],
    );
    assert.equal(options[0].isFormation, true);
    assert.equal(options[3].isFormation, false);
  });

  it("reprend les thèmes de la fiche, nettoyés et limités à 8", () => {
    assert.deepEqual(options[0].topics, ["Formules", "Tableaux croisés"]);
    assert.equal(options[1].topics.length, MAX_TOPICS);
    assert.deepEqual(options[2].topics, []);
  });

  it("propose le nom du produit comme intitulé", () => {
    assert.equal(options[0].formation, "Excel de A à Z");
  });
});

describe("e-mail de remise d'une attestation", () => {
  it("cite la formation, le code et le lien de vérification", () => {
    const page = html("AttestationDeliveryEmail", {
      clientName: "Awa Ouédraogo",
      formation: "Excel de A à Z",
      code: "RI-2026-K7M3QX",
      verifyUrl:
        "https://www.reference-informatique.com/verification/RI-2026-K7M3QX",
    });
    assert.match(page, /Awa Ouédraogo/);
    assert.match(page, /Excel de A à Z/);
    assert.match(page, /RI-2026-K7M3QX/);
    assert.match(
      page,
      /href="https:\/\/www\.reference-informatique\.com\/verification\/RI-2026-K7M3QX"/,
    );
    assert.doesNotMatch(page, /localhost/);
  });
});

describe("menu d'administration", () => {
  it("contient les attestations et l'équipe", () => {
    const hrefs = buildAdminNav({
      quotes: 0,
      messages: 0,
      deliveries: 0,
      toPrepare: 0,
      enRoute: 0,
      whatsapp: 0,
    }).flatMap((group) => group.items.map((item) => item.href));
    assert.ok(hrefs.includes("/admin/attestations"));
    assert.ok(hrefs.includes("/admin/equipe"));
  });
});

/** Corps de chaque action exportée d'un fichier d'actions. */
function actionBodies(file: string): { name: string; body: string }[] {
  const source = readFileSync(path.join(__dirname, "..", file), "utf8");
  return source
    .split(/^export async function /m)
    .slice(1)
    .map((part) => ({
      name: part.slice(0, part.indexOf("(")),
      body: part.slice(part.indexOf("{")),
    }));
}

describe("actions réservées à l'administrateur", () => {
  const actions = actionBodies("lib/actions/admin/attestations.ts");

  it("expose bien les cinq actions", () => {
    assert.deepEqual(actions.map((action) => action.name).sort(), [
      "createAttestationAction",
      "createAttestationBatchAction",
      "sendAttestationEmailAction",
      "setAttestationStatusAction",
      "updateAttestationAction",
    ]);
  });

  it("corriger : seulement une attestation valide, journalisé, sans jamais changer le code", () => {
    const body = actions.find(
      (a) => a.name === "updateAttestationAction",
    )!.body;
    assert.match(body, /row\.status !== "VALIDE"/);
    assert.match(body, /"attestation\.update"/);
    const server = readFileSync(
      path.join(__dirname, "..", "lib/attestations/server.ts"),
      "utf8",
    );
    const update = server.slice(
      server.indexOf("export async function updateAttestation"),
      server.indexOf("export async function getPublicAttestation"),
    );
    assert.match(update, /fullName: input\.fullName/);
    assert.doesNotMatch(update, /code:|status:|createdBy/);
  });

  it("vérifient le rôle avant toute lecture ou écriture", () => {
    for (const action of actions) {
      const first = action.body
        .split("\n")
        .slice(1)
        .find((line) => line.trim() !== "");
      assert.match(
        first ?? "",
        /await requireAdmin\(\)/,
        `${action.name} doit commencer par requireAdmin()`,
      );
    }
  });
});
