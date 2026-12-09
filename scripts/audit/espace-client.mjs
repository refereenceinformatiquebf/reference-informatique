/**
 * Contrôle interactif de l'espace client sur la fixture /dev/espace-client
 * (fausses données, aucune connexion, aucun envoi) : aperçu, tuiles qui ouvrent
 * les onglets, prochaine action, destination de la licence Mac, états vide et
 * « à régler », clavier, débordement.
 *
 *   BASE_URL=http://localhost:3000 node scripts/audit/espace-client.mjs [dossier]
 */
import { mkdirSync } from "node:fs";
import { BASE_URL, launch, newPage, report } from "./browser.mjs";

const folder = process.argv[2] ?? "scripts/audit/apres";
mkdirSync(folder, { recursive: true });
const URL = `${BASE_URL}/dev/espace-client`;

const browser = await launch();
const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });

const selectedTab = (page) =>
  page.locator('[role="tab"][aria-selected="true"]').first().innerText();

/* ------------------------------ Mobile ------------------------------ */
for (const width of [320, 390]) {
  const page = await newPage(browser, { width, height: 844 });
  await page.goto(URL, { waitUntil: "networkidle", timeout: 60000 });
  const tag = `mobile ${width}`;
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  check(`${tag} : aucun débordement`, overflow <= 0, `${overflow}px`);
  await page.screenshot({ path: `${folder}/espace-m${width}.png` });
  await page.close();
}

/* ------------------------------ Bureau ------------------------------ */
{
  const page = await newPage(browser, { width: 1440, height: 900 });
  await page.goto(URL, { waitUntil: "networkidle", timeout: 60000 });

  const overview = page.getByRole("region", { name: "Aperçu de votre espace" });
  check("aperçu présent", (await overview.count()) === 1);
  const tiles = await overview.getByRole("button").count();
  check("trois tuiles", tiles === 3, `${tiles}`);
  const action = overview.getByRole("link").first();
  check(
    "prochaine action : dernière licence",
    /Accéder à ma licence/.test(await action.innerText()),
    await action.innerText(),
  );
  check(
    "prochaine action : mène à la licence Windows",
    (await action.getAttribute("href")) ===
      "/espace-client/licences/pack-activation-windows11et10-et-office365-a-vie",
    (await action.getAttribute("href")) ?? "",
  );

  check(
    "onglet de départ : formations",
    /Mes formations/.test(await selectedTab(page)),
  );
  await overview.getByRole("button", { name: /Commandes/ }).click();
  check(
    "tuile Commandes ouvre l'onglet commandes",
    /Mes commandes/.test(await selectedTab(page)),
  );
  await overview.getByRole("button", { name: /Devis en cours/ }).click();
  check(
    "tuile Devis ouvre l'onglet devis",
    /Mes devis/.test(await selectedTab(page)),
  );
  await overview.getByRole("button", { name: /Achats? prêts?/ }).click();
  check(
    "tuile Achats ouvre l'onglet formations",
    /Mes formations/.test(await selectedTab(page)),
  );

  // Clavier : une tuile se focalise et s'active à Entrée
  const commandes = overview.getByRole("button", { name: /Commandes/ });
  await commandes.focus();
  await page.keyboard.press("Enter");
  check(
    "clavier : Entrée sur une tuile change d'onglet",
    /Mes commandes/.test(await selectedTab(page)),
  );
  const focusRing = await commandes.evaluate(
    (el) => getComputedStyle(el).boxShadow !== "none",
  );
  check("clavier : anneau de focus visible sur la tuile", focusRing);

  // Dates : pas de format numérique ambigu, même fuseau que le serveur
  await page.getByRole("tab", { name: /Mes commandes/ }).click();
  const body = await page.locator("main").innerText();
  check(
    "dates écrites en toutes lettres",
    /\d{1,2} (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre) \d{4}/.test(
      body,
    ),
  );
  await page.close();
}

/* ------------------------------ États ------------------------------- */
{
  const page = await newPage(browser, { width: 390, height: 844 });

  // Licence Mac : sa carte et la prochaine action mènent à SA page
  await page.goto(`${URL}?etat=mac`, { waitUntil: "networkidle" });
  const action = page
    .getByRole("region", { name: "Aperçu de votre espace" })
    .getByRole("link")
    .first();
  check(
    "Mac : prochaine action → page licence Mac",
    (await action.getAttribute("href")) ===
      "/espace-client/licences-mac/pack-activation-office-2024-mac-a-vie",
    (await action.getAttribute("href")) ?? "",
  );
  const macCard = await page
    .locator('a[href*="pack-activation-office-2024-mac-a-vie"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  check(
    "Mac : aucune carte ne l'envoie vers le lecteur de formation",
    macCard.length >= 1 &&
      macCard.every((href) => href.startsWith("/espace-client/licences-mac/")),
    macCard.join(" | "),
  );
  await page.screenshot({ path: `${folder}/espace-mac-m.png` });

  // Paiement à finir : passe avant tout
  await page.goto(`${URL}?etat=attente`, { waitUntil: "networkidle" });
  const pending = page
    .getByRole("region", { name: "Aperçu de votre espace" })
    .getByRole("link")
    .first();
  check(
    "à régler : « Reprendre la commande » vers /commande/<slug>",
    (await pending.innerText()).includes("Reprendre la commande") &&
      (await pending.getAttribute("href")) ===
        "/commande/prise-de-parole-en-public",
    (await pending.getAttribute("href")) ?? "",
  );
  check(
    "à régler : la tuile Commandes annonce « 1 à régler »",
    (await page.getByText("1 à régler").count()) === 1,
  );

  // Compte vide
  await page.goto(`${URL}?etat=vide`, { waitUntil: "networkidle" });
  const discover = page
    .getByRole("region", { name: "Aperçu de votre espace" })
    .getByRole("link")
    .first();
  check(
    "vide : on propose la boutique",
    (await discover.getAttribute("href")) === "/boutique",
  );
  check(
    "vide : message « Aucune formation »",
    (await page.getByText("Aucune formation pour le moment").count()) === 1,
  );
  await page.screenshot({ path: `${folder}/espace-vide-m.png` });
  await page.close();
}

await browser.close();
process.exit(report(results));
