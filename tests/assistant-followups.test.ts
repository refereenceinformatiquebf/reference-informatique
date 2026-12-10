/**
 * Commandes à relancer : on s'assure que le client n'a PAS payé avant de les montrer (vérification
 * auprès de la passerelle, pure et testée sans réseau), « le client a payé » et le rapport e-mail de
 * l'assistant (lecture du code). Aucune base. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  checkPayments,
  needsGatewayCheck,
  type CheckableOrder,
} from "../lib/assistant/payment-check";
import { canAssistantMarkPaid } from "../lib/assistant/rules";
import { reportRecipients } from "../lib/assistant/report-recipients";

const read = (file: string) =>
  readFileSync(path.join(__dirname, "..", file), "utf8");

const online = (
  id: string,
  over: Partial<CheckableOrder> = {},
): CheckableOrder => ({
  id,
  amount: 4000,
  status: "EN_ATTENTE",
  paymentProvider: "SASPAY",
  providerSessionId: `sess_${id}`,
  ...over,
});
const manual = (id: string): CheckableOrder =>
  online(id, { paymentProvider: "WHATSAPP_MANUAL", providerSessionId: null });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("vérification du paiement avant relance", () => {
  it("seules les commandes en ligne non payées ont une session à interroger", () => {
    assert.equal(needsGatewayCheck(online("a")), true);
    assert.equal(needsGatewayCheck(online("a", { status: "ECHOUE" })), true);
    assert.equal(needsGatewayCheck(online("a", { status: "PAYE" })), false);
    assert.equal(
      needsGatewayCheck(online("a", { providerSessionId: null })),
      false,
    );
    assert.equal(needsGatewayCheck(manual("a")), false);
  });

  it("une commande réglée chez nous (sans passerelle) est « ouverte » sans aucun appel réseau", async () => {
    let calls = 0;
    const result = await checkPayments(
      [manual("m1"), online("n1", { providerSessionId: null })],
      async () => {
        calls += 1;
        return true;
      },
    );
    assert.equal(calls, 0);
    assert.equal(result.get("m1"), "open");
    assert.equal(result.get("n1"), "open");
  });

  it("payée chez la passerelle → « paid » (à retirer) ; non payée → « open » (à relancer)", async () => {
    const result = await checkPayments(
      [online("paye"), online("impaye")],
      async (order) => order.id === "paye",
    );
    assert.equal(result.get("paye"), "paid");
    assert.equal(result.get("impaye"), "open");
  });

  it("passerelle en erreur → « unknown », JAMAIS « open » : on ne relance pas un client qui a peut-être payé", async () => {
    const result = await checkPayments(
      [online("a"), online("b")],
      async (order) => {
        if (order.id === "a") throw new Error("SasPay injoignable");
        return false;
      },
    );
    assert.equal(result.get("a"), "unknown");
    assert.equal(result.get("b"), "open");
  });

  it("passerelle trop lente → « unknown » au bout du délai, sans bloquer les autres", async () => {
    const started = Date.now();
    const result = await checkPayments(
      [online("lente"), online("rapide")],
      async (order) => {
        if (order.id === "lente") await sleep(500);
        return false;
      },
      { timeoutMs: 40 },
    );
    assert.equal(result.get("lente"), "unknown");
    assert.equal(result.get("rapide"), "open");
    assert.ok(
      Date.now() - started < 400,
      "ne doit pas attendre la passerelle lente",
    );
  });

  it("la concurrence est limitée (la passerelle accepte 300 appels par minute)", async () => {
    let running = 0;
    let peak = 0;
    const orders = Array.from({ length: 12 }, (_, i) => online(`o${i}`));
    const result = await checkPayments(
      orders,
      async () => {
        running += 1;
        peak = Math.max(peak, running);
        await sleep(5);
        running -= 1;
        return false;
      },
      { concurrency: 3 },
    );
    assert.equal(result.size, 12);
    assert.ok(peak <= 3, `pic de ${peak} appels simultanés`);
    assert.ok(peak >= 2, "la vérification doit bien être parallèle");
  });

  it("au-delà du plafond, le reste est « unknown » : jamais de rafale illimitée d'appels", async () => {
    let calls = 0;
    const orders = Array.from({ length: 10 }, (_, i) => online(`o${i}`));
    const result = await checkPayments(
      orders,
      async () => {
        calls += 1;
        return false;
      },
      { max: 4 },
    );
    assert.equal(calls, 4);
    assert.equal([...result.values()].filter((v) => v === "open").length, 4);
    assert.equal([...result.values()].filter((v) => v === "unknown").length, 6);
  });

  it("liste vide : rien à faire", async () => {
    const result = await checkPayments([], async () => {
      throw new Error("ne doit pas être appelé");
    });
    assert.equal(result.size, 0);
  });
});

describe("qui peut noter qu'un client a payé", () => {
  const NOW = new Date("2026-12-12T12:00:00Z");
  const order = (over: {
    status?: string;
    createdById?: string | null;
    at?: string;
  }) => ({
    status: over.status ?? "EN_ATTENTE",
    createdById: over.createdById === undefined ? null : over.createdById,
    createdAt: new Date(over.at ?? "2026-12-12T09:00:00Z"),
  });
  const can = (o: ReturnType<typeof order>) =>
    canAssistantMarkPaid(o, "alex", NOW);

  it("sa propre commande : tout de suite, sans attendre une heure ni être dans la liste", () => {
    assert.equal(
      can(order({ createdById: "alex", at: "2026-12-12T11:59:00Z" })),
      true,
    );
    assert.equal(can(order({ createdById: "alex", status: "ECHOUE" })), true);
    // même ancienne (avant le premier jour visible) : c'est sa vente
    assert.equal(
      can(order({ createdById: "alex", at: "2026-12-01T10:00:00Z" })),
      true,
    );
  });

  it("jamais une commande déjà payée, annulée ou remboursée, même la sienne", () => {
    for (const status of ["PAYE", "ANNULE", "REMBOURSE"]) {
      assert.equal(can(order({ createdById: "alex", status })), false, status);
      assert.equal(can(order({ status })), false, status);
    }
  });

  it("la commande d'un autre : seulement si elle est dans sa liste « À relancer »", () => {
    assert.equal(can(order({})), true);
    assert.equal(can(order({ createdById: "proprietaire" })), true);
    assert.equal(
      can(order({ at: "2026-12-12T11:30:00Z" })),
      false,
      "moins d'une heure",
    );
    assert.equal(
      can(order({ at: "2026-12-09T12:00:00Z" })),
      false,
      "avant le premier jour visible",
    );
  });
});

describe("page « À relancer » et menu (lecture du code)", () => {
  it("la page vérifie auprès de SasPay avant d'afficher ; le menu reste rapide (sans appel réseau)", () => {
    const page = read("app/assistant/relances/page.tsx");
    assert.match(page, /getVerifiedFollowUps\(\)/);
    assert.doesNotMatch(page, /[^d]getFollowUps\(\)/);
    const layout = read("app/assistant/layout.tsx");
    assert.match(layout, /getFollowUps\(\)/);
    assert.doesNotMatch(layout, /getVerifiedFollowUps/);
  });

  it("la liste vérifiée ne garde que les commandes confirmées « open »", () => {
    const queries = read("lib/assistant/verified-follow-ups.ts");
    assert.match(queries, /checks\.get\(order\.id\) === "open"/);
    assert.match(queries, /syncSaspayOrder\(\{/);
  });

  it("une commande payée en ligne est vérifiée au plus une fois par minute (pas de rafale au rechargement)", () => {
    const queries = read("lib/assistant/verified-follow-ups.ts");
    assert.match(queries, /OPEN_TTL_MS = 60_000/);
  });
});

describe("« Le client a payé » (lecture du code)", () => {
  const source = read("lib/actions/assistant/payment.ts");
  const start = source.indexOf("export async function markClientPaidAction");
  const body = source.slice(source.indexOf("{", start));
  const firstLine =
    body
      .split("\n")
      .slice(1)
      .find((line) => line.trim() !== "") ?? "";

  it("vérifie le rôle assistant en première ligne, et jamais le rôle administrateur", () => {
    assert.ok(start > 0);
    assert.match(firstLine, /await requireAssistant\(\)/);
    assert.doesNotMatch(source, /requireAdmin|from "@\/lib\/actions\/admin\//);
  });

  it("vit seule dans son fichier : les actions de relance gardent zéro moyen de valider un paiement", () => {
    const actions = source.match(/export async function \w+/g) ?? [];
    assert.deepEqual(actions, ["export async function markClientPaidAction"]);
    const orders = read("lib/actions/assistant/orders.ts");
    assert.doesNotMatch(
      orders,
      /markOrderPaid|syncSaspayOrder|cancelSaspaySession|markClientPaid/,
    );
    assert.match(orders, /from "@\/lib\/assistant\/follow-up-order"/);
    assert.match(source, /from "@\/lib\/assistant\/follow-up-order"/);
  });

  it("ne touche qu'une commande qu'il a créée ou de sa liste (règle pure canAssistantMarkPaid)", () => {
    assert.match(
      body,
      /await payableOrder\(text\(formData, "orderId"\), assistant\.id\)/,
    );
    assert.match(body, /ne peut plus être validée/);
    const loader = read("lib/assistant/follow-up-order.ts");
    assert.match(
      loader,
      /canAssistantMarkPaid\(order, assistantId, new Date\(\)\)/,
    );
  });

  it("l'assistant valide aussi les commandes qu'il a créées : le client paie avec lui", () => {
    assert.doesNotMatch(body, /createdById === assistant\.id/);
  });

  it("exige un motif, interroge SasPay AVANT de valider, annule la session ouverte (pas de double paiement)", () => {
    assert.match(body, /reason\.length < 3/);
    const sync = body.indexOf("syncSaspayOrder(order)");
    const cancel = body.indexOf("cancelSaspaySession(");
    const pay = body.indexOf("markOrderPaid({");
    assert.ok(
      sync > 0 && cancel > sync && pay > cancel,
      "ordre : vérifier, annuler, valider",
    );
  });

  it("si SasPay ne répond pas, on ne valide pas à l'aveugle", () => {
    assert.match(body, /SasPay ne répond pas/);
  });

  it("l'historique garde qui a validé et pourquoi ; l'action est journalisée", () => {
    assert.match(body, /provider: "WHATSAPP_MANUAL"/);
    assert.match(body, /actorLabel: label/);
    assert.match(body, /Paiement confirmé par l'assistant/);
    assert.match(body, /"order\.assistant_paid"/);
  });

  it("le bouton est proposé dans « À relancer » et sur ses propres commandes, et demande un motif", () => {
    const cards = read("components/assistant/order-cards.tsx");
    assert.match(
      cards,
      /chaseActions \|\|\s*\(assistantId && row\.createdById === assistantId\)/,
    );
    assert.match(
      read("app/assistant/commandes/page.tsx"),
      /assistantId=\{assistant\.id\}/,
    );
    assert.match(cards, /action=\{markClientPaidAction\}/);
    assert.match(cards, /reasonRequired: true/);
  });
});

describe("rapport e-mail des relances (lecture du code)", () => {
  const digest = read("lib/checkout/call-digest.ts");

  it("les assistants le reçoivent ; sans assistant, il continue d'aller au propriétaire", () => {
    assert.match(digest, /role: "ASSISTANT", email: \{ not: null \}/);
    assert.match(
      digest,
      /assistants\.length === 0\) return sendAdminReport\(\)/,
    );
    assert.match(
      digest,
      /sendAssistantReport\(reportRecipients\(assistants, extra\?\.value\)\)/,
    );
  });

  it("une deuxième adresse s'ajoute à celle du compte, sans doublon ; une adresse mal écrite est ignorée", () => {
    const account = [{ email: "assistant@exemple.com", name: "Alex" }];
    assert.deepEqual(reportRecipients(account, ["alex2@exemple.com"]), [
      { email: "assistant@exemple.com", name: "Alex" },
      { email: "alex2@exemple.com" },
    ]);
    assert.deepEqual(
      reportRecipients(account, [
        "ASSISTANT@exemple.com",
        " alex2@exemple.com ",
        "alex2@exemple.com",
      ]),
      [
        { email: "assistant@exemple.com", name: "Alex" },
        { email: "alex2@exemple.com" },
      ],
    );
    assert.deepEqual(
      reportRecipients(account, ["alex@gmailcom", 42, null]),
      account,
    );
    for (const nothing of [null, undefined, "alex2@exemple.com", {}]) {
      assert.deepEqual(reportRecipients(account, nothing), account);
    }
  });

  it("la version assistant ne contient jamais d'e-mail de client et mène à son espace, pas à l'administration", () => {
    const start = digest.indexOf("async function sendAssistantReport");
    const body = digest.slice(
      start,
      digest.indexOf("async function sendAdminReport"),
    );
    assert.match(body, /clientEmail: null/);
    assert.match(body, /\/assistant\/relances/);
    assert.doesNotMatch(body, /\/admin|getClientEmail/);
  });

  it("la liste est vérifiée auprès de SasPay, et une commande n'est signalée qu'une seule fois", () => {
    assert.match(digest, /listVerifiedFollowUps\(\)/);
    assert.match(digest, /adminDigestSentAt: \{ not: null \}/);
    assert.match(digest, /data: \{ adminDigestSentAt: new Date\(\) \}/);
  });

  it("l'e-mail d'un assistant est envoyé en mode « assistant » (texte et lien dédiés)", () => {
    const send = read("lib/email/send.ts");
    assert.match(send, /export async function sendAssistantFollowUpDigest/);
    assert.match(send, /audience: "assistant"/);
    const tpl = read("lib/email/templates/pending-orders-digest.tsx");
    assert.match(tpl, /Ouvrir mes relances/);
  });
});
