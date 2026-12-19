/**
 * Mode test du propriétaire (voir comme un visiteur du Burkina) et fiches des produits réservés ouvertes
 * par lien direct. Aucune base, aucun réseau. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { KEYS } from "../lib/catalog/keys";
import {
  ALL_PRODUCTS,
  findVisibleProduct,
  isProductAvailable,
  visibleProducts,
} from "../lib/catalog";
import {
  TEST_COUNTRY_COOKIE,
  TEST_COUNTRY_MAX_AGE_SECONDS,
  TEST_COUNTRY_ON,
  effectiveCountry,
} from "../lib/auth/test-country";
import {
  TEST_NOTE_LINE,
  isTestOrderNote,
  keyNoteSummary,
  orderNote,
} from "../lib/key-order/rules";

const read = (file: string) =>
  fs.readFileSync(path.join(__dirname, "..", file), "utf8");

describe("effectiveCountry : le cookie ne donne aucun droit seul", () => {
  it("administrateur vérifié + cookie : vu au Burkina, quel que soit le pays réel", () => {
    for (const real of ["MA", "FR", null] as const) {
      assert.deepEqual(
        effectiveCountry({
          real,
          cookie: TEST_COUNTRY_ON,
          adminVerified: true,
        }),
        { country: "BF", testMode: true },
      );
    }
  });

  it("cookie sans administrateur vérifié (visiteur, client, cookie recopié) : le pays réel", () => {
    assert.deepEqual(
      effectiveCountry({
        real: "FR",
        cookie: TEST_COUNTRY_ON,
        adminVerified: false,
      }),
      { country: "FR", testMode: false },
    );
    assert.deepEqual(
      effectiveCountry({
        real: null,
        cookie: TEST_COUNTRY_ON,
        adminVerified: false,
      }),
      { country: null, testMode: false },
    );
  });

  it("administrateur sans cookie, ou cookie d'une autre valeur : le pays réel", () => {
    for (const cookie of [undefined, "", "0", "true", "BF"]) {
      assert.deepEqual(
        effectiveCountry({ real: "MA", cookie, adminVerified: true }),
        { country: "MA", testMode: false },
      );
    }
  });

  it("le mode s'arrête seul : douze heures au plus", () => {
    assert.equal(TEST_COUNTRY_MAX_AGE_SECONDS, 12 * 60 * 60);
  });
});

describe("mode test : câblage (lecture des sources)", () => {
  it("lib/geo.ts n'interroge la session que si le cookie est présent, et exige un administrateur vérifié", () => {
    const geo = read("lib/geo.ts");
    assert.match(
      geo,
      /cookie === TEST_COUNTRY_ON\s*\?\s*\(await getVerifiedAdmin\(\)\) !== null/,
    );
    assert.match(geo, /export async function isOwnerTestMode/);
    assert.match(geo, /effectiveCountry\(\{ real, cookie, adminVerified \}\)/);
  });

  it("activer : réservé à l'administrateur, journalisé, cookie à durée limitée", () => {
    const action = read("lib/actions/admin/test-mode.ts");
    assert.ok(
      action.indexOf("await requireAdmin()") < action.indexOf("jar.set("),
      "l'administrateur est vérifié avant d'écrire le cookie",
    );
    assert.match(action, /TEST_COUNTRY_MAX_AGE_SECONDS/);
    assert.match(action, /audit\(/);
    assert.match(action, /sameSite: "lax"/);
  });

  it("arrêter : ne demande aucun droit, supprime seulement le cookie", () => {
    const action = read("lib/actions/test-mode.ts");
    assert.doesNotMatch(action, /requireAdmin|prisma/);
    assert.match(action, /jar\.delete\(TEST_COUNTRY_COOKIE\)/);
  });

  it("le cadre du site reste statique : aucune lecture de cookie côté serveur dans le layout ni le bandeau", () => {
    const layout = read("app/layout.tsx");
    const banner = read("components/marketing/test-mode-banner.tsx");
    assert.doesNotMatch(layout, /next\/headers/);
    assert.doesNotMatch(banner, /next\/headers/);
    assert.match(layout, /<TestModeBanner \/>/);
  });

  it("le bandeau ne s'affiche que pour un administrateur connecté, jamais dans l'administration", () => {
    const banner = read("components/marketing/test-mode-banner.tsx");
    assert.match(banner, /profile\?\.role !== "ADMIN"/);
    assert.match(banner, /pathname\.startsWith\("\/admin"\)/);
    // La vérification de session n'est lancée que si le cookie est là.
    assert.match(banner, /return flagged \? <Reminder \/> : null/);
  });

  it("la page d'administration et son menu existent", () => {
    assert.match(read("lib/admin/nav.ts"), /\/admin\/mode-test/);
    const page = read("app/admin/mode-test/page.tsx");
    assert.match(page, /startTestModeAction/);
    assert.match(page, /stopTestModeAction/);
    for (const key of KEYS) assert.ok(key.slug.length > 0);
  });

  it("une commande de la clé passée en mode test est marquée, sans événement Meta", () => {
    const action = read("lib/actions/key-order.ts");
    assert.match(action, /const testMode = await isOwnerTestMode\(\)/);
    assert.match(action, /test: testMode/);
    assert.match(action, /note: orderNote\(input, testMode\)/);
    assert.match(
      action,
      /testMode\s*\?\s*Promise\.resolve\(\)\s*:\s*sendMetaInitiateCheckoutEvent/,
    );
    const orders = read("lib/orders.ts");
    assert.match(
      orders,
      /isTestOrderNote\(order\.internalNote\)\s*\?\s*Promise\.resolve\(\)\s*:\s*sendMetaPurchaseEvent/,
    );
    assert.match(
      read("app/commande/retour/page.tsx"),
      /justPaid && !isTestOrderNote\(order\.internalNote\)/,
    );
  });
});

describe("notes des commandes d'essai", () => {
  const input = {
    wish: { kind: "asap" } as const,
    mode: "livraison" as const,
    payment: "delivery" as const,
    city: "Ouagadougou",
  };

  it("la note d'une commande ordinaire n'est pas marquée", () => {
    assert.doesNotMatch(orderNote(input), /essai/);
    assert.equal(isTestOrderNote(orderNote(input)), false);
  });

  it("la note d'une commande d'essai porte la ligne dédiée, relue par l'e-mail à l'équipe", () => {
    const note = orderNote(input, true);
    assert.ok(note.split("\n").includes(TEST_NOTE_LINE));
    assert.equal(isTestOrderNote(note), true);
    assert.match(keyNoteSummary(note) ?? "", /Commande d'essai/);
    assert.equal(isTestOrderNote(null), false);
    assert.equal(isTestOrderNote(undefined), false);
  });

  it("un client ne peut pas se faire passer pour une commande d'essai : la note est écrite par le serveur", () => {
    const action = read("lib/actions/key-order.ts");
    assert.doesNotMatch(action, /text\(formData, "(test|note)"\)/);
  });
});

describe("produits réservés : introuvables dans la boutique, lisibles par leur lien", () => {
  const restricted = ALL_PRODUCTS.filter((p) => p.restrictedTo?.length);

  it("les quatre clés sont réservées au Burkina", () => {
    assert.ok(restricted.length >= 4);
    for (const key of KEYS) assert.deepEqual(key.restrictedTo, ["BF"]);
  });

  it("hors Burkina : ni listées ni commandables", () => {
    for (const country of ["FR", "MA", null] as const) {
      const listed = visibleProducts(country).map((p) => p.slug);
      for (const product of restricted) {
        assert.ok(
          !listed.includes(product.slug),
          `${product.slug} listé (${country})`,
        );
        assert.equal(isProductAvailable(product, country), false);
        assert.equal(findVisibleProduct(product.slug, country), undefined);
      }
    }
  });

  it("au Burkina : listées et commandables", () => {
    for (const product of restricted) {
      assert.equal(isProductAvailable(product, "BF"), true);
      assert.ok(visibleProducts("BF").some((p) => p.slug === product.slug));
    }
  });

  it("la fiche s'ouvre par son lien même hors Burkina, sans bouton de commande, non indexée", () => {
    const page = read("app/boutique/[slug]/page.tsx");
    assert.doesNotMatch(page, /getVisibleProduct/);
    assert.match(page, /const product = await getProduct\(slug\)/);
    assert.match(
      page,
      /const canOrder = isProductAvailable\(product, country\)/,
    );
    assert.match(page, /robots: \{ index: false, follow: false \}/);
    // Le lien de commande n'existe que si l'on peut commander (bouton principal ET barre mobile).
    const orderLinks = page.match(/<Link href=\{orderHref\}>/g) ?? [];
    assert.equal(orderLinks.length, 2);
    for (const match of page.matchAll(/<Link href=\{orderHref\}>/g)) {
      const before = page.slice(Math.max(0, match.index - 900), match.index);
      assert.match(before, /canOrder \? \(/);
    }
    assert.match(page, /Cette offre est réservée au Burkina Faso/);
  });

  it("le formulaire de commande renvoie vers la fiche au lieu d'une page introuvable", () => {
    const page = read("app/commande/[slug]/page.tsx");
    assert.match(page, /if \(!product\) notFound\(\)/);
    assert.match(
      page,
      /if \(!isProductAvailable\(product, country\)\) redirect\(productPath\(product\.slug\)\)/,
    );
    assert.doesNotMatch(page, /getVisibleProduct/);
  });

  it("la boutique, le plan du site et l'espace client restent filtrés par pays", () => {
    assert.match(read("app/sitemap.ts"), /restrictedTo/);
    assert.match(read("app/boutique/page.tsx"), /getVisitorCountry/);
    assert.match(
      read("app/espace-client/page.tsx"),
      /getVisibleProducts\(await getVisitorCountry\(\)\)/,
    );
  });

  it("le nom du cookie est stable (le bandeau et le serveur le lisent)", () => {
    assert.equal(TEST_COUNTRY_COOKIE, "ri_test_burkina");
  });
});
