/**
 * Base « Clients WhatsApp » : isolation entre assistant et administration. Contrôles statiques du
 * code (chaque action revérifie le rôle, l'assistant ne supprime jamais, les composants partagés
 * n'ouvrent aucune porte vers l'administration). Aucune base. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const ROOT = path.join(__dirname, "..");
const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8");

function filesUnder(dir: string, matcher: RegExp): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(path.join(ROOT, dir))) {
    const rel = `${dir}/${entry}`;
    if (statSync(path.join(ROOT, rel)).isDirectory())
      out.push(...filesUnder(rel, matcher));
    else if (matcher.test(entry)) out.push(rel);
  }
  return out;
}

function actionBodies(file: string): { name: string; body: string }[] {
  return read(file)
    .split(/^export async function /m)
    .slice(1)
    .map((part) => ({
      name: part.slice(0, part.indexOf("(")),
      body: part.slice(part.indexOf("{")),
    }));
}

const firstLine = (body: string) =>
  body
    .split("\n")
    .slice(1)
    .find((line) => line.trim() !== "") ?? "";

describe("actions de l'assistant sur ses clients", () => {
  const file = "lib/actions/assistant/clients.ts";
  const actions = actionBodies(file);

  it("expose exactement les sept actions prévues, aucune suppression", () => {
    assert.deepEqual(actions.map((a) => a.name).sort(), [
      "archiveClientAction",
      "createClientAction",
      "markContactedAction",
      "restoreClientAction",
      "sendClientEmailAction",
      "sendClientReceiptAction",
      "updateClientAction",
    ]);
  });

  it("vérifient le rôle assistant avant toute lecture ou écriture", () => {
    for (const action of actions) {
      assert.match(
        firstLine(action.body),
        /await requireAssistant\(\)/,
        action.name,
      );
    }
  });

  it("n'importent ni l'administration ni la suppression", () => {
    const source = read(file);
    for (const forbidden of [
      "requireAdmin",
      "lib/actions/admin/",
      "deleteCore",
      "deleteClient",
      "setEmailsEnabled",
    ]) {
      assert.ok(
        !source.includes(forbidden),
        `ne doit pas contenir ${forbidden}`,
      );
    }
  });

  it("agissent toujours en tant qu'ASSISTANT (jamais ADMIN)", () => {
    const source = read(file);
    assert.match(source, /role: "ASSISTANT"/);
    assert.doesNotMatch(source, /role: "ADMIN"/);
  });
});

describe("actions de l'administrateur sur la base", () => {
  const file = "lib/actions/admin/whatsapp-clients.ts";
  const actions = actionBodies(file);

  it("vérifient le rôle administrateur avant toute lecture ou écriture", () => {
    assert.ok(actions.length >= 9);
    for (const action of actions) {
      assert.match(
        firstLine(action.body),
        /await requireAdmin\(\)/,
        action.name,
      );
    }
  });

  it("journalisent les modifications dans le journal d'audit", () => {
    const source = read(file);
    for (const code of [
      "whatsapp_client.create",
      "whatsapp_client.update",
      "whatsapp_client.delete",
      "whatsapp_client.archive",
      "whatsapp_client.emails_on",
      "whatsapp_client.emails_off",
    ]) {
      assert.ok(source.includes(code), code);
    }
  });

  it("l'interrupteur d'e-mails n'est réglable QUE par l'administrateur", () => {
    for (const file of [
      "lib/actions/assistant/clients.ts",
      "lib/whatsapp-clients/actions-core.ts",
    ]) {
      assert.ok(!read(file).includes("setEmailsEnabled"), file);
    }
  });
});

describe("pages", () => {
  it("chaque page de l'assistant revérifie le rôle", () => {
    for (const file of [
      "app/assistant/clients/page.tsx",
      "app/assistant/clients/nouveau/page.tsx",
      "app/assistant/clients/[id]/page.tsx",
      "app/assistant/clients/[id]/modifier/page.tsx",
    ]) {
      assert.match(read(file), /requireAssistantView\(\)/, file);
    }
  });

  it("chaque page de l'administration revérifie le rôle", () => {
    for (const file of [
      "app/admin/clients-whatsapp/page.tsx",
      "app/admin/clients-whatsapp/nouveau/page.tsx",
      "app/admin/clients-whatsapp/[id]/page.tsx",
      "app/admin/clients-whatsapp/[id]/modifier/page.tsx",
    ]) {
      assert.match(read(file), /requireAdmin\(\)/, file);
    }
  });

  it("les pages de fiche renvoient « introuvable » quand la fiche n'est pas à l'acteur", () => {
    for (const file of [
      "app/assistant/clients/[id]/page.tsx",
      "app/assistant/clients/[id]/modifier/page.tsx",
    ]) {
      assert.match(read(file), /if \(!found[^)]*\) notFound\(\)/, file);
    }
  });
});

describe("composants partagés", () => {
  const files = filesUnder("components/whatsapp-clients", /\.tsx?$/);

  it("existent", () => assert.ok(files.length >= 6));

  it("n'écrivent aucune adresse d'administration (les pages les fournissent)", () => {
    for (const file of files) {
      assert.doesNotMatch(read(file), /["'`]\/admin/, file);
    }
  });

  it("n'importent pas les actions de l'administration", () => {
    for (const file of files) {
      assert.doesNotMatch(read(file), /lib\/actions\/admin\//, file);
    }
  });
});

describe("couche de données", () => {
  const source = read("lib/whatsapp-clients/server.ts");

  it("toute lecture d'un assistant est filtrée par propriétaire dans la requête", () => {
    for (const name of ["listClients", "usedServices", "loadOwned"]) {
      const start = source.indexOf(`function ${name}(`);
      assert.ok(start >= 0, name);
      const body = source.slice(start, start + 900);
      assert.match(body, /scope\(actor\)/, name);
    }
  });

  it("revérifie la propriété avec la règle pure canAccessClient", () => {
    assert.ok((source.match(/canAccessClient\(/g) ?? []).length >= 3);
  });

  it("la suppression est réservée par la règle pure canDeleteClient", () => {
    const start = source.indexOf("export async function deleteClient(");
    assert.match(source.slice(start, start + 400), /canDeleteClient\(actor\)/);
  });
});

describe("route du reçu PDF", () => {
  const source = read("app/api/recu/client/[id]/route.ts");

  it("exige une session et la double authentification de l'administrateur", () => {
    assert.match(source, /getCurrentProfile\(\)/);
    assert.match(source, /getVerifiedAdmin\(\)/);
  });

  it("répond « introuvable » (404) plutôt que de confirmer l'existence d'une fiche", () => {
    assert.match(source, /status: 404/);
    assert.match(
      source,
      /if \(!actor \|\| !isClientId\(id\)\) return notFound\(\)/,
    );
  });

  it("jamais de cache partagé ni d'indexation", () => {
    assert.match(source, /private, no-store/);
    assert.match(source, /noindex/);
  });
});

describe("export CSV de l'administration", () => {
  const source = read("app/admin/export/[what]/route.ts");

  it("n'exporte les clients WhatsApp que pour un administrateur vérifié et journalise l'export", () => {
    assert.match(source, /getVerifiedAdmin\(\)/);
    assert.match(source, /case "clients-whatsapp"/);
    assert.match(source, /audit\(/);
  });
});
