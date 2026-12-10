/**
 * Licences, codes et commission : isolation entre assistants et administration. Contrôles statiques du
 * code (rôle vérifié en première ligne, lectures filtrées par assistant, valeurs jamais en clair dans
 * un historique, aucune adresse d'administration côté assistant). Aucune base. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const read = (file: string) =>
  readFileSync(path.join(__dirname, "..", file), "utf8");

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

describe("actions de l'assistant : licences", () => {
  const file = "lib/actions/assistant/stock.ts";
  const actions = actionBodies(file);

  it("une seule action, qui vérifie le rôle assistant avant toute lecture ou écriture", () => {
    assert.deepEqual(
      actions.map((a) => a.name),
      ["drawStockAction"],
    );
    assert.match(firstLine(actions[0].body), /await requireAssistant\(\)/);
  });

  it("n'importe ni l'administration, ni l'import, ni la remise en stock, ni le retrait", () => {
    const source = read(file);
    for (const forbidden of [
      "requireAdmin",
      "lib/actions/admin/",
      "importStock",
      "restockItem",
      "withdrawItem",
    ]) {
      assert.ok(!source.includes(forbidden), forbidden);
    }
  });

  it("agit toujours en tant qu'ASSISTANT et lit la fiche avec le même filtre de propriétaire", () => {
    const source = read(file);
    assert.match(source, /role: "ASSISTANT" as const/);
    assert.doesNotMatch(source, /role: "ADMIN"/);
    assert.match(source, /await getClient\(actor, ficheRaw\)/);
  });
});

describe("actions de l'administrateur : stock et commission", () => {
  for (const file of [
    "lib/actions/admin/stock.ts",
    "lib/actions/admin/commission.ts",
  ]) {
    const actions = actionBodies(file);
    it(`${file} : chaque action vérifie le rôle administrateur en première ligne`, () => {
      assert.ok(actions.length >= 3);
      for (const action of actions)
        assert.match(
          firstLine(action.body),
          /await requireAdmin\(\)/,
          action.name,
        );
    });
  }

  it("chaque modification est journalisée", () => {
    const stock = read("lib/actions/admin/stock.ts");
    const commission = read("lib/actions/admin/commission.ts");
    for (const code of ["stock.import", "stock.restock", "stock.withdraw"])
      assert.ok(stock.includes(code), code);
    for (const code of [
      "commission.rate",
      "commission.payout",
      "commission.payout_void",
    ])
      assert.ok(commission.includes(code), code);
  });

  it("aucune action de l'assistant ne touche aux taux ni aux versements", () => {
    for (const file of [
      "lib/actions/assistant/stock.ts",
      "lib/actions/assistant/clients.ts",
      "lib/actions/assistant/orders.ts",
    ]) {
      const source = read(file);
      for (const forbidden of [
        "setCommissionRate",
        "recordPayout",
        "voidPayout",
        "commissionRate",
        "commissionPayout",
      ]) {
        assert.ok(!source.includes(forbidden), `${file} : ${forbidden}`);
      }
    }
  });
});

describe("pages", () => {
  it("chaque page de l'assistant revérifie le rôle", () => {
    for (const file of [
      "app/assistant/commission/page.tsx",
      "app/assistant/licences/page.tsx",
    ]) {
      assert.match(read(file), /requireAssistantView\(\)/, file);
    }
  });

  it("chaque page du propriétaire revérifie le rôle", () => {
    for (const file of [
      "app/admin/licences-assistant/page.tsx",
      "app/admin/equipe/[id]/commission/page.tsx",
      "app/admin/equipe/[id]/page.tsx",
    ]) {
      assert.match(read(file), /requireAdmin\(\)/, file);
    }
  });

  it("les pages du propriétaire refusent un profil qui n'est pas assistant", () => {
    for (const file of [
      "app/admin/equipe/[id]/commission/page.tsx",
      "app/admin/equipe/[id]/page.tsx",
    ]) {
      assert.match(
        read(file),
        /assistant\.role !== "ASSISTANT"\) notFound\(\)/,
        file,
      );
    }
  });

  it("la page de l'assistant ne charge que SA commission (jamais d'identifiant venu de l'adresse)", () => {
    const page = read("app/assistant/commission/page.tsx");
    assert.match(page, /loadCommission\(assistant\.id, now\)/);
    assert.doesNotMatch(page, /params\.assistant|searchParams[^;]*assistant\b/);
  });
});

describe("composants partagés avec l'assistant", () => {
  it("n'écrivent aucune adresse d'administration (les pages les fournissent)", () => {
    for (const file of [
      "components/assistant/commission-view.tsx",
      "components/assistant/dashboard-view.tsx",
      "components/stock/stock-draw-form.tsx",
      "components/stock/stock-history.tsx",
      "components/stock/stock-counts.tsx",
      "components/stock/fiche-stock-panel.tsx",
      "components/stock/copy-button.tsx",
      "lib/assistant/nav.ts",
    ]) {
      assert.doesNotMatch(read(file), /["'`]\/admin/, file);
    }
  });
});

describe("couche de données : cloisonnement", () => {
  const stock = read("lib/stock/server.ts");
  const commission = read("lib/assistant/commission-server.ts");

  it("un assistant ne lit que SES envois, dans la requête elle-même", () => {
    const list = stock.slice(
      stock.indexOf("export async function listItems"),
      stock.indexOf("export async function itemsForClient"),
    );
    assert.match(list, /actor\.role === "ASSISTANT"/);
    assert.match(list, /where\.sentById = actor\.id/);
    const forClient = stock.slice(
      stock.indexOf("export async function itemsForClient"),
      stock.indexOf(
        "/* ------------------------------------------------------------------ tirage */",
      ),
    );
    assert.match(forClient, /sentById: actor\.id/);
  });

  it("le tirage lie une fiche seulement si elle appartient à l'assistant, puis verrouille atomiquement", () => {
    const draw = stock.slice(
      stock.indexOf("export async function drawItem"),
      stock.indexOf(
        "/* ------------------------------------------------------------------ propriétaire */",
      ),
    );
    assert.match(draw, /createdById: actor\.id/);
    assert.match(draw, /FOR UPDATE SKIP LOCKED/);
    assert.match(draw, /status = 'DISPONIBLE'/);
  });

  it("l'import date chaque valeur d'une milliseconde de plus : le lot est tiré dans l'ordre du fichier", () => {
    const start = stock.indexOf("export async function importStock");
    const importer = stock.slice(
      start,
      stock.indexOf(
        "/* ------------------------------------------------------------------ lecture */",
      ),
    );
    assert.match(importer, /receivedAt: new Date\(base \+ index\)/);
    assert.match(stock, /ORDER BY received_at ASC, id ASC/);
  });

  it("remise en stock et retrait : administrateur seulement (règle dans la couche de données)", () => {
    for (const name of ["restockItem", "withdrawItem"]) {
      const start = stock.indexOf(`export async function ${name}(`);
      assert.match(
        stock.slice(start, start + 500),
        /actor\.role !== "ADMIN"/,
        name,
      );
    }
  });

  it("l'historique d'une fiche ne garde qu'une valeur masquée", () => {
    const at = stock.indexOf("type: EVENT.STOCK_SENT");
    assert.ok(at > 0);
    assert.match(stock.slice(at - 200, at + 300), /maskValue\(/);
  });

  it("la commission est lue par identifiant d'assistant, jamais pour tous", () => {
    assert.ok(
      (commission.match(/createdById: assistantId/g) ?? []).length >= 2,
    );
    assert.match(commission, /where: \{ assistantId \}/);
  });

  it("taux et versements : la couche de données vérifie que le profil est bien un assistant", () => {
    assert.ok(
      (commission.match(/await assistantExists\(db, assistantId\)/g) ?? [])
        .length >= 2,
    );
  });
});

describe("relevé PDF et alertes", () => {
  const route = read("app/api/commission/releve/route.ts");

  it("un assistant ne reçoit que le sien ; l'administrateur doit avoir validé la double authentification", () => {
    assert.match(
      route,
      /profile\.role === "ASSISTANT"[^]*targetId = profile\.id/,
    );
    assert.match(route, /getVerifiedAdmin\(\)/);
  });

  it("« introuvable » (404) plutôt que de confirmer l'existence d'un assistant ; jamais de cache partagé", () => {
    assert.match(route, /status: 404/);
    assert.match(
      route,
      /assistant\.role !== "ASSISTANT"\) return notFound\(\)/,
    );
    assert.match(route, /private, no-store/);
    assert.match(route, /noindex/);
  });

  it("l'alerte de stock ne casse jamais l'espace si la table manque", () => {
    const alerts = read("lib/stock/alerts.ts");
    assert.match(alerts, /try \{/);
    assert.match(alerts, /return \[\]/);
  });

  it("la commission du tableau de bord ne l'empêche jamais de s'afficher", () => {
    const queries = read("lib/assistant/dashboard-queries.ts");
    assert.match(queries, /Lecture TOLÉRANTE/);
    assert.match(
      queries,
      /commission = null|commission: DashboardCommission \| null = null/,
    );
  });
});
