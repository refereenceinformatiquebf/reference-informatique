/**
 * L'espace assistant ne laisse rien filer : chaque page et chaque action revérifie le rôle
 * côté serveur, et ce que l'assistant lit ne contient aucun champ hors de son périmètre.
 * Contrôles statiques du code + transformation des lignes. Aucune base. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { toAssistantRows } from "../lib/assistant/queries";
import { buildAssistantAlerts, buildAssistantNav } from "../lib/assistant/nav";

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

describe("actions de l'assistant", () => {
  const actions = actionBodies("lib/actions/assistant/orders.ts");

  it("expose exactement trois actions : noter une relance, relancer par e-mail, créer une commande", () => {
    assert.deepEqual(actions.map((a) => a.name).sort(), [
      "createAssistantOrderAction",
      "markChasedAction",
      "remindByEmailAction",
    ]);
  });

  it("vérifient le rôle assistant avant toute lecture ou écriture", () => {
    for (const action of actions) {
      const first = action.body
        .split("\n")
        .slice(1)
        .find((line) => line.trim() !== "");
      assert.match(first ?? "", /await requireAssistant\(\)/, action.name);
    }
  });

  it("n'offrent aucun moyen de valider un paiement, rembourser, annuler ou modifier", () => {
    const source = read("lib/actions/assistant/orders.ts");
    for (const forbidden of [
      "markOrderPaid",
      "refundPaidOrder",
      "cancelUnpaidOrder",
      "validateOrderManually",
      "updateDeliveryStatus",
      "markPaid: true",
    ]) {
      assert.ok(
        !source.includes(forbidden),
        `ne doit pas contenir ${forbidden}`,
      );
    }
    assert.match(source, /markPaid: false/);
  });
});

describe("pages de l'assistant", () => {
  it("chaque page (et la mise en page) revérifie le rôle", () => {
    for (const file of [
      "app/assistant/layout.tsx",
      "app/assistant/page.tsx",
      "app/assistant/relances/page.tsx",
      "app/assistant/commandes/page.tsx",
      "app/assistant/commandes/nouvelle/page.tsx",
      "app/assistant/disponibilite/page.tsx",
    ]) {
      assert.match(read(file), /requireAssistantView\(\)/, file);
    }
  });

  it("aucune page de l'assistant n'importe l'administration", () => {
    for (const file of filesUnder("app/assistant", /\.tsx?$/)) {
      const source = read(file);
      assert.doesNotMatch(source, /requireAdmin|lib\/actions\/admin\//, file);
      assert.doesNotMatch(source, /href="\/admin|href: "\/admin/, file);
    }
    for (const file of [
      "lib/assistant/nav.ts",
      "components/assistant/order-cards.tsx",
    ]) {
      assert.doesNotMatch(read(file), /["'`]\/admin/, file);
    }
  });

  it("le menu n'a que neuf entrées, toutes sous /assistant", () => {
    const items = buildAssistantNav(4).flatMap((group) => group.items);
    assert.equal(items.length, 9);
    assert.ok(items.every((item) => item.href.startsWith("/assistant")));
    const alerts = buildAssistantAlerts(4);
    assert.equal(alerts.length, 1);
    assert.ok(alerts.every((alert) => alert.href.startsWith("/assistant")));
    assert.deepEqual(buildAssistantAlerts(0), []);
  });
});

describe("ce que l'assistant lit", () => {
  const source = read("lib/assistant/queries.ts");

  it("ne sélectionne jamais jeton, note interne, paiements ni données brutes", () => {
    for (const forbidden of [
      "accessToken",
      "internalNote",
      "payments",
      "rawPayload",
      "providerSessionId",
      "clientIp",
      "userAgent",
      "fbp",
      "fbc",
    ]) {
      assert.ok(!source.includes(forbidden), `ne doit pas lire ${forbidden}`);
    }
  });

  const order = {
    id: "3f9a1c7b-1111-4222-8333-444455556666",
    quantity: 1,
    amount: 4000,
    status: "EN_ATTENTE" as const,
    channel: "BOUTIQUE" as const,
    paymentProvider: "SASPAY" as const,
    reminderSentAt: null,
    createdAt: new Date("2026-12-10T09:00:00Z"),
    product: {
      name: "Pack Activation Windows 10/11 + Office 365 à vie",
      slug: "pack-activation-windows11et10-et-office365-a-vie",
    },
    service: null,
    profile: {
      name: "Awa Ouédraogo",
      email: "awa@exemple.com",
      phone: "+22670123456",
      country: "Burkina Faso",
    },
    createdById: null,
    events: [],
  };

  it("n'expose que les champs prévus, sans e-mail", async () => {
    const [row] = await toAssistantRows([order]);
    assert.deepEqual(Object.keys(row).sort(), [
      "amount",
      "canEmailReminder",
      "clientName",
      "createdAt",
      "createdById",
      "id",
      "lastChase",
      "phone",
      "productName",
      "quantity",
      "ref",
      "status",
      "whatsappUrl",
    ]);
    assert.equal(row.ref, "3F9A1C7B");
  });

  it("fournit le lien WhatsApp vers le client avec le message de relance", async () => {
    const [row] = await toAssistantRows([order]);
    assert.match(
      row.whatsappUrl ?? "",
      /^https:\/\/wa\.me\/22670123456\?text=/,
    );
    assert.match(decodeURIComponent(row.whatsappUrl ?? ""), /Awa/);
  });

  it("sans téléphone : pas de lien WhatsApp ; une commande payée n'en a jamais", async () => {
    const [noPhone] = await toAssistantRows([
      { ...order, profile: { ...order.profile, phone: null } },
    ]);
    assert.equal(noPhone.whatsappUrl, null);
    assert.equal(noPhone.phone, null);
    const [paid] = await toAssistantRows([
      { ...order, status: "PAYE" as const },
    ]);
    assert.equal(paid.whatsappUrl, null);
    assert.equal(paid.canEmailReminder, false);
  });

  it("relance par e-mail possible seulement pour un paiement en ligne jamais relancé", async () => {
    const [fresh] = await toAssistantRows([order]);
    assert.equal(fresh.canEmailReminder, true);
    const [done] = await toAssistantRows([
      { ...order, reminderSentAt: new Date() },
    ]);
    assert.equal(done.canEmailReminder, false);
    const [manual] = await toAssistantRows([
      {
        ...order,
        paymentProvider: "WHATSAPP_MANUAL" as const,
        channel: "WHATSAPP" as const,
      },
    ]);
    assert.equal(manual.canEmailReminder, false);
  });

  it("reprend la dernière relance notée (quand, par qui)", async () => {
    const at = new Date("2026-12-10T10:00:00Z");
    const [row] = await toAssistantRows([
      {
        ...order,
        events: [{ createdAt: at, actorLabel: "assistant@exemple.com" }],
      },
    ]);
    assert.deepEqual(row.lastChase, { at, by: "assistant@exemple.com" });
  });
});

describe("proxy", () => {
  it("décide du rôle avec la même règle pure que les contrôles serveur", () => {
    const proxy = read("proxy.ts");
    assert.match(proxy, /decideAccess/);
    assert.match(proxy, /STAFF_AREAS/);
  });

  it("l'espace client renvoie l'assistant vers son espace", () => {
    assert.match(
      read("app/espace-client/page.tsx"),
      /role === "ASSISTANT"\) redirect\("\/assistant"\)/,
    );
  });

  it("requireAdmin renvoie un assistant vers /assistant, jamais dans /admin", () => {
    const dal = read("lib/auth/dal.ts");
    assert.match(dal, /profile\.role !== "ADMIN"/);
    assert.match(dal, /homeFor\(profile\.role\)/);
    assert.match(dal, /export async function requireAssistant/);
  });
});
