/**
 * Aperçu de l'espace client : chiffres, prochaine action et destination des
 * cartes d'achat (dont la licence Mac, qui a sa propre page). Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  accessLink,
  isLicenceDelivery,
  nextAction,
  summarizeAccount,
  type SummaryAccess,
  type SummaryOrder,
} from "../lib/account/summary";

const day = (n: number) => new Date(2026, 11, n);

const access = (
  slug: string,
  grantedAt: Date,
  isLicence = false,
  href = `/espace-client/formations/${slug}`,
): SummaryAccess => ({
  grantedAt,
  isLicence,
  href,
  product: { name: `Produit ${slug}`, slug },
});

const order = (
  status: SummaryOrder["status"],
  createdAt: Date,
  slug: string | null = "pack",
): SummaryOrder => ({
  status,
  createdAt,
  product: slug ? { name: `Produit ${slug}`, slug } : null,
});

describe("destination d'un achat dans l'espace client", () => {
  it("une licence Windows mène à sa page licence", () => {
    assert.equal(
      accessLink("licence-edn", "pack-windows"),
      "/espace-client/licences/pack-windows",
    );
  });

  it("une licence Mac mène à SA page, pas au lecteur de formation", () => {
    assert.equal(
      accessLink("licence-edn-mac", "pack-mac"),
      "/espace-client/licences-mac/pack-mac",
    );
  });

  it("une formation (ou un produit hors catalogue) mène au lecteur", () => {
    assert.equal(
      accessLink("numerique", "excel"),
      "/espace-client/formations/excel",
    );
    assert.equal(
      accessLink(undefined, "ancien"),
      "/espace-client/formations/ancien",
    );
  });

  it("reconnaît les deux licences", () => {
    assert.equal(isLicenceDelivery("licence-edn"), true);
    assert.equal(isLicenceDelivery("licence-edn-mac"), true);
    assert.equal(isLicenceDelivery("numerique"), false);
    assert.equal(isLicenceDelivery(undefined), false);
  });
});

describe("chiffres de l'espace client", () => {
  it("compte achats prêts, commandes, paiements en attente et devis en cours", () => {
    const summary = summarizeAccount({
      access: [1, 2],
      orders: [
        { status: "PAYE" },
        { status: "EN_ATTENTE" },
        { status: "ECHOUE" },
      ],
      quotes: [
        { status: "NOUVEAU" },
        { status: "DEVIS_ENVOYE" },
        { status: "ACCEPTE" },
        { status: "REFUSE" },
      ],
    });
    assert.deepEqual(summary, {
      ready: 2,
      orders: 3,
      pendingPayments: 1,
      openQuotes: 2,
    });
  });

  it("un compte vide donne des zéros", () => {
    assert.deepEqual(summarizeAccount({ access: [], orders: [], quotes: [] }), {
      ready: 0,
      orders: 0,
      pendingPayments: 0,
      openQuotes: 0,
    });
  });
});

describe("prochaine action", () => {
  it("un paiement commencé passe avant tout, le plus récent d'abord", () => {
    const action = nextAction({
      access: [access("excel", day(1))],
      orders: [
        order("EN_ATTENTE", day(2), "ancien"),
        order("EN_ATTENTE", day(5), "recent"),
        order("PAYE", day(6), "paye"),
      ],
    });
    assert.equal(action.kind, "resume-payment");
    assert.equal(action.href, "/commande/recent");
  });

  it("une commande en attente sans produit (service) n'est pas reprise", () => {
    const action = nextAction({
      access: [access("excel", day(1))],
      orders: [order("EN_ATTENTE", day(2), null)],
    });
    assert.equal(action.kind, "open-purchase");
  });

  it("sinon on rouvre le dernier achat, avec sa vraie destination", () => {
    const action = nextAction({
      access: [
        access("excel", day(1)),
        access(
          "pack-mac",
          day(9),
          true,
          "/espace-client/licences-mac/pack-mac",
        ),
      ],
      orders: [order("PAYE", day(9), "pack-mac")],
    });
    assert.equal(action.kind, "open-purchase");
    assert.equal(action.href, "/espace-client/licences-mac/pack-mac");
    assert.equal(action.label, "Accéder à ma licence");
  });

  it("sans rien : on propose la boutique", () => {
    const action = nextAction({ access: [], orders: [] });
    assert.equal(action.kind, "discover");
    assert.equal(action.href, "/boutique");
  });

  it("ne modifie pas les listes reçues", () => {
    const orders = [order("EN_ATTENTE", day(1), "a"), order("PAYE", day(2))];
    const accessList = [access("a", day(1)), access("b", day(3))];
    nextAction({ access: accessList, orders });
    assert.equal(orders[0].product?.slug, "a");
    assert.equal(accessList[0].product.slug, "a");
  });
});
