/**
 * Contrôle du tableau de bord sur la page de fixtures /dev/admin-dashboard
 * (fausses données, aucune connexion, aucun envoi) : états plein / vide /
 * calme, boutons « Valider » sur les commandes non payées et ouverture de la
 * confirmation (sans la valider), ordre de lecture sur mobile.
 *
 *   BASE_URL=http://localhost:3000 node scripts/audit/tableau-de-bord.mjs
 */
import { BASE_URL, launch, newPage, report } from "./browser.mjs";

const URL = `${BASE_URL}/dev/admin-dashboard`;
const browser = await launch();
const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });

const page = await newPage(browser, { width: 1440, height: 900 });
page.on("request", (request) => {
  if (request.method() !== "GET" && request.url().startsWith(BASE_URL)) {
    check("aucun envoi parti", false, request.url());
  }
});

await page.goto(URL, { waitUntil: "networkidle", timeout: 60000 });
const text = await page.locator("main").innerText();
check(
  "plein : titre et actions rapides",
  /Tableau de bord/.test(text) &&
    /Nouvelle commande/.test(text) &&
    /Ajouter un produit/.test(text) &&
    /Paiements en attente/.test(text),
);
check(
  "plein : bloc « À faire maintenant » avec 5 tuiles cliquables",
  (await page
    .locator(
      'main a[href*="/admin/commandes?statut"], main a[href="/admin/devis"], main a[href="/admin/messages"]',
    )
    .count()) >= 5,
);
check(
  "plein : 4 boutons Valider (commandes non payées)",
  (await page.getByRole("button", { name: "Valider", exact: true }).count()) ===
    4,
);
check(
  "plein : tendance calculée (+18 % ou −x %)",
  /[+−]\d+ % vs (7|30) j précédents/.test(text),
);
check(
  "plein : pays et canaux affichés",
  /Burkina Faso/.test(text) && /Boutique en ligne/.test(text),
);

// Valider ouvre une confirmation, ne valide rien.
await page
  .getByRole("button", { name: "Valider", exact: true })
  .first()
  .click();
await page.getByRole("dialog").waitFor();
const dialog = await page.getByRole("dialog").innerText();
check(
  "Valider : demande confirmation avant d'agir",
  /Valider le paiement de/.test(dialog),
  dialog.slice(0, 60),
);
await page.keyboard.press("Escape");

// Sans pixel ni envoi : états vide et calme.
await page.goto(`${URL}?etat=calme`, { waitUntil: "networkidle" });
check(
  "calme : « Tout est à jour »",
  /Tout est à jour/.test(await page.locator("main").innerText()),
);
await page.goto(`${URL}?etat=vide`, { waitUntil: "networkidle" });
const empty = await page.locator("main").innerText();
check(
  "vide : états vides utiles",
  /Aucune commande pour l'instant/.test(empty) &&
    /Pas encore de vente/.test(empty) &&
    /Créer une commande/.test(empty),
);
check(
  "vide : aucune valeur inventée (pas de tendance)",
  !/vs (7|30) j précédents/.test(empty),
);
await page.close();

// Mobile : les commandes récentes passent avant les statistiques secondaires.
const mobile = await newPage(browser, { width: 390, height: 844 });
await mobile.goto(URL, { waitUntil: "networkidle" });
const order = await mobile.evaluate(() => {
  const y = (label) => {
    const heading = [...document.querySelectorAll("h2")].find((h) =>
      h.textContent?.includes(label),
    );
    return heading ? heading.getBoundingClientRect().top + scrollY : -1;
  };
  return {
    faire: y("À faire"),
    ventes: y("Ventes"),
    recentes: y("Commandes récentes"),
    produits: y("Meilleurs produits"),
  };
});
check(
  "mobile : À faire → Ventes → Commandes récentes → Meilleurs produits",
  order.faire < order.ventes &&
    order.ventes < order.recentes &&
    order.recentes < order.produits,
  JSON.stringify(order),
);
await mobile.close();

// Équipe : la carte des commandes manuelles des assistants n'existe que s'il y a des assistants
{
  const withTeam = await newPage(browser, { width: 1280, height: 900 });
  await withTeam.goto(URL, { waitUntil: "networkidle", timeout: 60000 });
  check(
    "équipe : carte « commandes manuelles » avec le nom et le total de chaque assistant",
    (await withTeam.getByText("Équipe : commandes manuelles").count()) === 1 &&
      (await withTeam.getByText("Issa Sawadogo").count()) === 1 &&
      (await withTeam.getByLabel("58 commandes créées au total").count()) === 1,
  );
  check(
    "équipe : lien vers le détail de l'équipe",
    (await withTeam.locator('a[href="/admin/equipe"]').count()) >= 1,
  );
  await withTeam.close();

  const noTeam = await newPage(browser, { width: 1280, height: 900 });
  await noTeam.goto(`${URL}?etat=vide`, {
    waitUntil: "networkidle",
    timeout: 60000,
  });
  check(
    "équipe : aucune carte sans assistant",
    (await noTeam.getByText("Équipe : commandes manuelles").count()) === 0,
  );
  await noTeam.close();
}

await browser.close();
process.exit(report(results));
