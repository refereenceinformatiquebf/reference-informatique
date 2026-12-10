/**
 * « Voir comme un assistant » (aperçu du propriétaire, en lecture seule). La décision est pure et
 * testée seule ; des contrôles statiques verrouillent que les ACTIONS ne peuvent jamais passer par
 * l'aperçu (un administrateur en aperçu ne peut rien faire à la place de l'assistant). Aucune base.
 * Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { decideAccess, type AppRole } from "../lib/auth/access";
import {
  PREVIEW_COOKIE,
  PREVIEW_MAX_AGE_SECONDS,
  isPreviewTarget,
  resolveAssistantView,
} from "../lib/auth/assistant-view";

const root = path.join(__dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

function filesUnder(dir: string, pattern: RegExp): string[] {
  return readdirSync(path.join(root, dir)).flatMap((name) => {
    const relative = `${dir}/${name}`;
    return statSync(path.join(root, relative)).isDirectory()
      ? filesUnder(relative, pattern)
      : pattern.test(name)
        ? [relative]
        : [];
  });
}

const ASSISTANT_ID = "3f2c8a10-5b7d-4e21-9c44-0a1b2c3d4e5f";
type P = { id: string; role: AppRole };
const admin: P = { id: "admin-1", role: "ADMIN" };
const alex: P = { id: ASSISTANT_ID, role: "ASSISTANT" };

function run(
  viewer: P,
  cookie: string | undefined,
  options: { verified?: boolean; target?: P | null } = {},
) {
  const calls = { verified: 0, loaded: [] as string[] };
  const promise = resolveAssistantView({
    viewer,
    cookie,
    adminVerified: async () => {
      calls.verified += 1;
      return options.verified ?? true;
    },
    loadAssistant: async (id) => {
      calls.loaded.push(id);
      return options.target === undefined ? alex : options.target;
    },
  });
  return { promise, calls };
}

describe("aperçu : décision pure", () => {
  it("l'assistant voit son propre espace ; le cookie est ignoré, rien n'est vérifié ni chargé", async () => {
    const { promise, calls } = run(alex, ASSISTANT_ID);
    assert.deepEqual(await promise, { mode: "self", profile: alex });
    assert.equal(calls.verified, 0);
    assert.deepEqual(calls.loaded, []);
  });

  it("l'administrateur vérifié avec un cookie valide voit l'espace de l'ASSISTANT choisi", async () => {
    const { promise, calls } = run(admin, ASSISTANT_ID);
    const result = await promise;
    assert.equal(result.mode, "preview");
    if (result.mode === "preview") {
      assert.equal(result.profile.id, ASSISTANT_ID);
      assert.equal(result.admin.id, "admin-1");
    }
    assert.deepEqual(calls.loaded, [ASSISTANT_ID]);
  });

  it("sans cookie : refusé, sans rien vérifier ni charger", async () => {
    const { promise, calls } = run(admin, undefined);
    assert.deepEqual(await promise, { mode: "denied" });
    assert.equal(calls.verified, 0);
    assert.deepEqual(calls.loaded, []);
  });

  it("cookie qui n'est pas un identifiant : refusé, rien n'est chargé", async () => {
    for (const cookie of [
      "",
      "abc",
      "../admin",
      "1; DROP TABLE profiles",
      `${ASSISTANT_ID}x`,
      "' OR 1=1 --",
    ]) {
      const { promise, calls } = run(admin, cookie);
      assert.deepEqual(await promise, { mode: "denied" }, cookie);
      assert.deepEqual(calls.loaded, [], cookie);
    }
  });

  it("double authentification non validée : refusé, et la cible n'est même pas lue", async () => {
    const { promise, calls } = run(admin, ASSISTANT_ID, { verified: false });
    assert.deepEqual(await promise, { mode: "denied" });
    assert.equal(calls.verified, 1);
    assert.deepEqual(calls.loaded, []);
  });

  it("la cible doit être un assistant : un administrateur, un client ou un inconnu sont refusés", async () => {
    for (const target of [
      { id: "x", role: "ADMIN" as const },
      { id: "x", role: "CLIENT" as const },
      null,
    ]) {
      const { promise } = run(admin, ASSISTANT_ID, { target });
      assert.deepEqual(
        await promise,
        { mode: "denied" },
        JSON.stringify(target),
      );
    }
  });

  it("un client, même avec un cookie valide, est refusé sans rien vérifier", async () => {
    const { promise, calls } = run({ id: "c", role: "CLIENT" }, ASSISTANT_ID);
    assert.deepEqual(await promise, { mode: "denied" });
    assert.equal(calls.verified, 0);
    assert.deepEqual(calls.loaded, []);
  });

  it("isPreviewTarget n'accepte qu'un UUID", () => {
    assert.equal(isPreviewTarget(ASSISTANT_ID), true);
    assert.equal(isPreviewTarget(ASSISTANT_ID.toUpperCase()), true);
    for (const bad of [
      undefined,
      "",
      "abc",
      "3f2c8a10-5b7d-4e21-9c44-0a1b2c3d4e5",
      `${ASSISTANT_ID}/..`,
    ]) {
      assert.equal(isPreviewTarget(bad), false, String(bad));
    }
  });

  it("le cookie dure deux heures au plus", () => {
    assert.ok(
      PREVIEW_MAX_AGE_SECONDS > 0 && PREVIEW_MAX_AGE_SECONDS <= 2 * 60 * 60,
    );
    assert.match(PREVIEW_COOKIE, /^[a-z_]+$/);
  });
});

describe("aperçu : garde d'accès du proxy", () => {
  it("par défaut, rien ne change : l'administrateur est renvoyé de /assistant", () => {
    assert.deepEqual(decideAccess("ADMIN", "/assistant"), {
      allow: false,
      to: "/admin",
      keepNext: false,
    });
    assert.deepEqual(
      decideAccess("ADMIN", "/assistant/licences", { viewAs: false }),
      {
        allow: false,
        to: "/admin",
        keepNext: false,
      },
    );
  });

  it("avec le cookie, l'administrateur entre dans /assistant (et seulement lui)", () => {
    assert.equal(
      decideAccess("ADMIN", "/assistant", { viewAs: true }).allow,
      true,
    );
    assert.equal(
      decideAccess("ADMIN", "/assistant/commission", { viewAs: true }).allow,
      true,
    );
    assert.equal(decideAccess("ADMIN", "/admin", { viewAs: true }).allow, true);
  });

  it("le cookie n'ouvre rien aux autres rôles", () => {
    assert.deepEqual(decideAccess("CLIENT", "/assistant", { viewAs: true }), {
      allow: false,
      to: "/espace-client",
      keepNext: false,
    });
    assert.deepEqual(decideAccess("ASSISTANT", "/admin", { viewAs: true }), {
      allow: false,
      to: "/assistant",
      keepNext: false,
    });
    assert.deepEqual(decideAccess(null, "/assistant", { viewAs: true }), {
      allow: false,
      to: "/connexion",
      keepNext: true,
    });
  });
});

describe("aperçu : les ACTIONS ne passent jamais par l'aperçu (lecture du code)", () => {
  it("requireAssistant reste strict : il ne lit aucun cookie et ne connaît pas l'aperçu", () => {
    const dal = read("lib/auth/dal.ts");
    const start = dal.indexOf("export async function requireAssistant()");
    const body = dal.slice(start, dal.indexOf("const resolveAssistantPage"));
    assert.ok(start > 0);
    assert.match(body, /profile\.role !== "ASSISTANT"/);
    assert.doesNotMatch(body, /cookies|PREVIEW|preview|resolveAssistantView/);
  });

  it("aucune action de l'assistant n'importe l'aperçu ni requireAssistantView", () => {
    for (const file of filesUnder("lib/actions/assistant", /\.ts$/)) {
      assert.doesNotMatch(
        read(file),
        /requireAssistantView|assistant-view|PREVIEW_COOKIE|lib\/actions\/preview/,
        file,
      );
    }
    assert.doesNotMatch(
      read("lib/whatsapp-clients/actions-core.ts"),
      /requireAssistantView|PREVIEW_COOKIE/,
    );
  });

  it("chaque page de l'espace assistant honore l'aperçu (requireAssistantView)", () => {
    const pages = filesUnder("app/assistant", /^page\.tsx$/);
    assert.ok(pages.length >= 9, String(pages.length));
    for (const file of pages)
      assert.match(read(file), /requireAssistantView\(\)/, file);
  });

  it("l'aperçu se vérifie côté serveur : administrateur vérifié (double authentification) et cible = assistant", () => {
    const dal = read("lib/auth/dal.ts");
    assert.match(dal, /resolveAssistantView\(\{/);
    assert.match(dal, /getAdminAssurance\(\)/);
    assert.match(dal, /assurance\.enrolled && !assurance\.verified/);
    assert.match(
      read("lib/auth/assistant-view.ts"),
      /assistant\.role !== "ASSISTANT"/,
    );
  });

  it("le proxy ne transmet que la PRÉSENCE du cookie (jamais une décision de rôle)", () => {
    const proxy = read("proxy.ts");
    assert.match(proxy, /viewAs: request\.cookies\.has\(PREVIEW_COOKIE\)/);
  });
});

describe("aperçu : ouverture et fermeture", () => {
  const start = read("lib/actions/admin/preview.ts");
  const stop = read("lib/actions/preview.ts");

  it("l'ouverture vérifie l'administrateur en première ligne, contrôle la cible et journalise", () => {
    const body = start.slice(
      start.indexOf("export async function startPreviewAction"),
    );
    const first =
      body
        .split("\n")
        .slice(1)
        .find((line) => line.trim() !== "") ?? "";
    assert.match(first, /await requireAdmin\(\)/);
    assert.match(body, /target\.role !== "ASSISTANT"/);
    assert.match(body, /"assistant\.preview"/);
  });

  it("le cookie est httpOnly, sameSite lax, limité dans le temps, et sécurisé en production", () => {
    assert.match(start, /httpOnly: true/);
    assert.match(start, /sameSite: "lax"/);
    assert.match(start, /maxAge: PREVIEW_MAX_AGE_SECONDS/);
    assert.match(start, /secure: process\.env\.NODE_ENV === "production"/);
  });

  it("la fermeture supprime le cookie et vit hors de lib/actions/admin (le cadre de l'assistant l'importe)", () => {
    assert.match(stop, /jar\.delete\(PREVIEW_COOKIE\)/);
    assert.doesNotMatch(stop, /requireAdmin|from "@\/lib\/actions\/admin/);
  });

  it("le cadre de l'assistant verrouille tout le contenu en aperçu et remplace « Se déconnecter »", () => {
    const layout = read("app/assistant/layout.tsx");
    assert.match(layout, /<fieldset\s+disabled/);
    assert.match(
      layout,
      /signOutAction=\{preview \? stopPreviewAction : signOut\}/,
    );
    assert.match(layout, /Quitter l'aperçu/);
    assert.doesNotMatch(layout, /["'`]\/admin/);
  });
});
