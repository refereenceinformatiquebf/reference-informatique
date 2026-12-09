/**
 * Parcours d'achat des deux packs en publicité, SANS RIEN SOUMETTRE :
 * fiche → bouton d'achat → formulaire → récapitulatif avec le bon total.
 * Tout envoi (action serveur, POST) est bloqué ; le bouton « Payer » n'est
 * jamais cliqué. Aucune commande, aucun e-mail, aucun paiement.
 *
 *   BASE_URL=https://www.reference-informatique.com node scripts/audit/parcours-pack.mjs
 */
import { BASE_URL, launch, newPage, report } from "./browser.mjs";

const PACKS = [
  { slug: "pack-activation-windows11et10-et-office365-a-vie", prix: /4[\s  ]?000[\s  ]?(F|FCFA)/ },
  { slug: "pack-activation-office-2024-mac-a-vie", prix: /5[\s  ]?000[\s  ]?(F|FCFA)/ },
];

const browser = await launch();
const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });

for (const pack of PACKS) {
  for (const [label, viewport] of [
    ["mobile", { width: 390, height: 844 }],
    ["bureau", { width: 1440, height: 900 }],
  ]) {
    const prefix = `${pack.slug.slice(0, 22)}… ${label}`;
    const page = await newPage(browser, viewport);
    const blocked = [];
    page.on("request", (request) => {
      if (request.method() !== "GET" && request.url().startsWith(BASE_URL)) {
        blocked.push(request.url());
      }
    });
    await page.route(
      (url) => url.href.startsWith(BASE_URL),
      (route) =>
        route.request().method() === "GET" ? route.continue() : route.abort(),
    );
    try {
      const response = await page.goto(`${BASE_URL}/${pack.slug}`, {
        waitUntil: "networkidle",
        timeout: 60000,
      });
      check(`${prefix} : la fiche répond`, response?.status() === 200, `HTTP ${response?.status()}`);

      const body = await page.locator("body").innerText();
      check(`${prefix} : le prix est affiché`, pack.prix.test(body));

      const links = await page
        .locator(`a[href="/commande/${pack.slug}"]`)
        .count();
      check(`${prefix} : boutons d'achat vers /commande/<pack>`, links >= 1, `${links} lien(s)`);

      const og = await page.evaluate(() => ({
        title: document.querySelector('meta[property="og:title"]')?.content ?? null,
        image: document.querySelector('meta[property="og:image"]')?.content ?? null,
      }));
      check(`${prefix} : aperçu de partage (og:title + og:image)`, Boolean(og.title && og.image));

      await page.goto(`${BASE_URL}/commande/${pack.slug}`, {
        waitUntil: "networkidle",
        timeout: 60000,
      });
      await page.locator("#co-name").fill("Test Audit");
      await page.locator("#co-phone").fill("70123456");
      await page.locator("#co-email").fill("audit@exemple.com");
      await page.getByRole("button", { name: /Continuer/ }).click();
      await page
        .getByText("Récapitulatif de votre commande")
        .waitFor({ timeout: 8000 });
      const recap = await page.locator("main").innerText();
      check(`${prefix} : récapitulatif avec le bon total`, pack.prix.test(recap));
      const pay = await page.getByRole("button", { name: /Payer/ }).count();
      check(`${prefix} : bouton « Payer » présent (non cliqué)`, pay >= 1);
      check(`${prefix} : aucun envoi n'est parti`, blocked.length === 0, blocked.join(", "));
    } catch (error) {
      check(`${prefix} : parcours`, false, error.message.slice(0, 120));
    }
    await page.close();
  }
}

await browser.close();
process.exit(report(results));
