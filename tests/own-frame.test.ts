/**
 * Cadre propre à l'administration et à l'espace de l'assistant : jamais deux en-têtes (celui du site
 * public au-dessus de celui de l'espace). Décision pure, sans navigateur. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { hasOwnFrame } from "../lib/own-frame";

describe("cadre propre : pas d'en-tête public en double", () => {
  it("l'administration et l'espace de l'assistant ont leur propre cadre", () => {
    for (const p of [
      "/admin",
      "/admin/equipe",
      "/admin/equipe/abc/commission",
      "/assistant",
      "/assistant/licences",
      "/assistant/clients/nouveau",
      "/assistant/clients/3f2c8a10-5b7d-4e21-9c44-0a1b2c3d4e5f/modifier",
    ]) {
      assert.equal(hasOwnFrame(p), true, p);
    }
  });

  it("les fixtures de ces espaces (hors production) montrent le même cadre", () => {
    for (const p of [
      "/dev/admin-dashboard",
      "/dev/admin-shell",
      "/dev/assistant",
      "/dev/assistant-pro",
      "/dev/assistant-dashboard",
      "/dev/attestations",
      "/dev/clients-whatsapp",
      "/dev/equipe",
    ]) {
      assert.equal(hasOwnFrame(p), true, p);
    }
  });

  it("le site public et l'espace client gardent l'en-tête et le pied de page du site", () => {
    for (const p of [
      "/",
      "/boutique",
      "/services",
      "/espace-client",
      "/commande/retour",
      "/connexion",
      "/dev/emails",
      "/administration-publique",
      "/assistants",
      "/assistance",
    ]) {
      assert.equal(hasOwnFrame(p), false, p);
    }
  });

  it("le cadre des pages passe bien par cette règle (plus de liste en dur dans le composant)", () => {
    const frame = readFileSync(
      path.join(__dirname, "..", "components/shell-frame.tsx"),
      "utf8",
    );
    assert.match(frame, /hasOwnFrame\(pathname\)/);
    assert.doesNotMatch(frame, /startsWith\("\/admin/);
  });
});
