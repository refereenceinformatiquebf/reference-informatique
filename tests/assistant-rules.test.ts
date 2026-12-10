/**
 * Règles de l'assistant : accès par rôle et par chemin, fenêtre « à relancer », ordre de
 * la liste, politique des commandes manuelles. Aucune base. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  areaOf,
  decideAccess,
  homeFor,
  type AppRole,
} from "../lib/auth/access";
import {
  CHASE_DEBOUNCE_MINUTES,
  FOLLOW_UP_MAX_AGE_DAYS,
  FOLLOW_UP_MIN_AGE_HOURS,
  FOLLOW_UP_VISIBLE_FROM,
  chaseIsDuplicate,
  followUpWindow,
  isFollowUpDue,
  manualOrderPolicy,
  sortFollowUps,
} from "../lib/assistant/rules";

const NOW = new Date("2026-12-10T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000);
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000);

describe("zones du site", () => {
  it("reconnaît /admin, /assistant, l'espace client et le reste", () => {
    assert.equal(areaOf("/admin"), "admin");
    assert.equal(areaOf("/admin/commandes/abc"), "admin");
    assert.equal(areaOf("/assistant"), "assistant");
    assert.equal(areaOf("/assistant/relances"), "assistant");
    assert.equal(areaOf("/espace-client"), "client");
    assert.equal(areaOf("/espace-client/licences/x"), "client");
    for (const open of [
      "/",
      "/boutique",
      "/commande/pack",
      "/verification/RI-2026-AAAAAA",
      "/api/recu/x",
    ]) {
      assert.equal(areaOf(open), "public", open);
    }
  });

  it("ne confond pas un chemin voisin avec une zone protégée", () => {
    assert.equal(areaOf("/administration-publique"), "public");
    assert.equal(areaOf("/assistants"), "public");
    assert.equal(areaOf("/assistant-ia"), "public");
  });
});

describe("décision d'accès (rôle × chemin)", () => {
  const roles: (AppRole | null)[] = ["ADMIN", "ASSISTANT", "CLIENT", null];
  const allowed = (role: AppRole | null, path: string) =>
    decideAccess(role, path).allow;

  it("l'administrateur n'entre que dans /admin (et l'espace client, comme un client)", () => {
    assert.equal(allowed("ADMIN", "/admin"), true);
    assert.equal(allowed("ADMIN", "/admin/commandes"), true);
    assert.equal(allowed("ADMIN", "/assistant"), false);
    assert.equal(allowed("ADMIN", "/espace-client"), true);
  });

  it("l'assistant n'entre que dans /assistant, JAMAIS dans /admin", () => {
    assert.equal(allowed("ASSISTANT", "/assistant"), true);
    assert.equal(allowed("ASSISTANT", "/assistant/commandes/nouvelle"), true);
    for (const adminPath of [
      "/admin",
      "/admin/commandes",
      "/admin/clients",
      "/admin/parametres",
      "/admin/administrateurs",
      "/admin/equipe",
      "/admin/export/commandes",
      "/admin/etat",
    ]) {
      assert.equal(allowed("ASSISTANT", adminPath), false, adminPath);
    }
  });

  it("un client n'entre ni dans /admin ni dans /assistant", () => {
    for (const path of [
      "/admin",
      "/admin/commandes",
      "/assistant",
      "/assistant/relances",
    ]) {
      assert.equal(allowed("CLIENT", path), false, path);
    }
    assert.equal(allowed("CLIENT", "/espace-client"), true);
  });

  it("sans session : les zones protégées renvoient à la connexion, en gardant la page", () => {
    for (const path of ["/admin", "/assistant", "/espace-client"]) {
      assert.deepEqual(decideAccess(null, path), {
        allow: false,
        to: "/connexion",
        keepNext: true,
      });
    }
  });

  it("le public reste ouvert à tous", () => {
    for (const role of roles) {
      for (const path of [
        "/",
        "/boutique",
        "/commande/pack-activation-mac",
        "/verification",
      ]) {
        assert.equal(allowed(role, path), true, `${role} ${path}`);
      }
    }
  });

  it("un rôle refusé est renvoyé chez lui", () => {
    assert.deepEqual(decideAccess("ASSISTANT", "/admin/clients"), {
      allow: false,
      to: "/assistant",
      keepNext: false,
    });
    assert.deepEqual(decideAccess("CLIENT", "/admin"), {
      allow: false,
      to: "/espace-client",
      keepNext: false,
    });
    assert.deepEqual(decideAccess("ADMIN", "/assistant"), {
      allow: false,
      to: "/admin",
      keepNext: false,
    });
    assert.equal(homeFor("ASSISTANT"), "/assistant");
  });
});

const EARLY = new Date("2026-01-01T00:00:00Z");

describe("commande à relancer", () => {
  it("fixe les bornes : une heure au moins, quatorze jours au plus", () => {
    assert.equal(FOLLOW_UP_MIN_AGE_HOURS, 1);
    assert.equal(FOLLOW_UP_MAX_AGE_DAYS, 14);
    // Premier jour visible très ancien : seule la règle des quatorze jours s'applique.
    const { newerThan, olderThan } = followUpWindow(NOW, EARLY);
    assert.equal(olderThan.toISOString(), "2026-12-10T11:00:00.000Z");
    assert.equal(newerThan.toISOString(), "2026-11-26T12:00:00.000Z");
  });

  it("exclut ce qui date de moins d'une heure, inclut pile une heure", () => {
    assert.equal(
      isFollowUpDue({ status: "EN_ATTENTE", createdAt: minutesAgo(59) }, NOW),
      false,
    );
    assert.equal(
      isFollowUpDue({ status: "EN_ATTENTE", createdAt: minutesAgo(60) }, NOW),
      true,
    );
    assert.equal(
      isFollowUpDue({ status: "EN_ATTENTE", createdAt: hoursAgo(5) }, NOW),
      true,
    );
  });

  it("exclut ce qui date de plus de quatorze jours", () => {
    assert.equal(
      isFollowUpDue(
        { status: "EN_ATTENTE", createdAt: hoursAgo(13 * 24) },
        NOW,
        EARLY,
      ),
      true,
    );
    assert.equal(
      isFollowUpDue(
        { status: "EN_ATTENTE", createdAt: hoursAgo(15 * 24) },
        NOW,
        EARLY,
      ),
      false,
    );
  });

  it("l'assistant ne voit que les commandes à partir du premier jour visible (10 décembre 2026)", () => {
    assert.equal(
      FOLLOW_UP_VISIBLE_FROM.toISOString(),
      "2026-12-10T00:00:00.000Z",
    );
    const due = (iso: string, at: Date = NOW) =>
      isFollowUpDue({ status: "EN_ATTENTE", createdAt: new Date(iso) }, at);
    // minuit pile : incluse ; une milliseconde avant : exclue (comparaison stricte, bornes exactes)
    assert.equal(due("2026-12-10T00:00:00.000Z"), true);
    assert.equal(due("2026-12-09T23:59:59.999Z"), false);
    assert.equal(due("2026-12-09T12:00:00.000Z"), false);
    assert.equal(due("2026-12-01T12:00:00.000Z"), false);
    assert.equal(due("2026-12-10T07:00:00.000Z"), true);
  });

  it("le premier jour visible ne bouge pas avec le temps ; au-delà de quatorze jours, l'âge reprend la main", () => {
    const later = new Date("2026-12-20T12:00:00Z");
    // 9 décembre = dans les quatorze jours mais AVANT le premier jour visible : toujours exclue
    assert.equal(
      isFollowUpDue(
        { status: "EN_ATTENTE", createdAt: new Date("2026-12-09T12:00:00Z") },
        later,
      ),
      false,
    );
    assert.equal(
      isFollowUpDue(
        { status: "EN_ATTENTE", createdAt: new Date("2026-12-11T12:00:00Z") },
        later,
      ),
      true,
    );
    const much = new Date("2027-01-15T12:00:00Z");
    // 10 décembre = après le premier jour visible, mais vieux de plus de quatorze jours : exclue
    assert.equal(
      isFollowUpDue(
        { status: "EN_ATTENTE", createdAt: new Date("2026-12-10T05:00:00Z") },
        much,
      ),
      false,
    );
    assert.equal(
      isFollowUpDue(
        { status: "EN_ATTENTE", createdAt: new Date("2027-01-10T05:00:00Z") },
        much,
      ),
      true,
    );
    assert.equal(
      followUpWindow(later).newerThan.toISOString(),
      "2026-12-09T23:59:59.999Z",
    );
  });

  it("ne garde que les paiements en attente ou échoués", () => {
    const createdAt = hoursAgo(3);
    assert.equal(isFollowUpDue({ status: "EN_ATTENTE", createdAt }, NOW), true);
    assert.equal(isFollowUpDue({ status: "ECHOUE", createdAt }, NOW), true);
    for (const status of ["PAYE", "ANNULE", "REMBOURSE"]) {
      assert.equal(isFollowUpDue({ status, createdAt }, NOW), false, status);
    }
  });
});

describe("ordre de la liste", () => {
  const row = (id: string, createdH: number, chaseH: number | null) => ({
    id,
    createdAt: hoursAgo(createdH),
    lastChase:
      chaseH === null
        ? null
        : { at: hoursAgo(chaseH), by: "assistant@exemple.com" },
  });

  it("jamais relancés d'abord (le plus récent en tête), puis relancés depuis le plus longtemps", () => {
    const sorted = sortFollowUps([
      row("chasse-recente", 30, 1),
      row("neuf-ancien", 48, null),
      row("chasse-ancienne", 30, 20),
      row("neuf-recent", 3, null),
    ]);
    assert.deepEqual(
      sorted.map((r) => r.id),
      ["neuf-recent", "neuf-ancien", "chasse-ancienne", "chasse-recente"],
    );
  });

  it("ne modifie pas la liste reçue", () => {
    const input = [row("a", 5, 1), row("b", 2, null)];
    sortFollowUps(input);
    assert.deepEqual(
      input.map((r) => r.id),
      ["a", "b"],
    );
  });
});

describe("double clic sur « J'ai relancé »", () => {
  it("ignore une relance notée il y a moins de dix minutes", () => {
    assert.equal(CHASE_DEBOUNCE_MINUTES, 10);
    assert.equal(chaseIsDuplicate(null, NOW), false);
    assert.equal(chaseIsDuplicate(minutesAgo(2), NOW), true);
    assert.equal(chaseIsDuplicate(minutesAgo(11), NOW), false);
  });
});

describe("politique des commandes manuelles", () => {
  it("l'administrateur peut valider le paiement, sa commande n'est pas silencieuse", () => {
    assert.deepEqual(manualOrderPolicy("ADMIN"), {
      canMarkPaid: true,
      silent: false,
    });
  });
  it("l'assistant ne valide jamais un paiement, et sa commande est silencieuse", () => {
    assert.deepEqual(manualOrderPolicy("ASSISTANT"), {
      canMarkPaid: false,
      silent: true,
    });
  });
});
