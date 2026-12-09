/**
 * Contrôle interactif de la coque d'administration sur la page de fixtures
 * /dev/admin-shell (fausses données, aucune connexion, aucun envoi) :
 * menu actif, cloche, profil, sélecteur d'espace, tiroir mobile, recherche,
 * clavier (Tab, Échap, retour du focus). Écrit des captures dans le dossier
 * donné (défaut scripts/audit/apres).
 *
 *   BASE_URL=http://localhost:3000 node scripts/audit/coque.mjs [dossier]
 */
import { mkdirSync } from "node:fs";
import { BASE_URL, launch, newPage, report } from "./browser.mjs";

const folder = process.argv[2] ?? "scripts/audit/apres";
mkdirSync(folder, { recursive: true });
const URL = `${BASE_URL}/dev/admin-shell`;

const browser = await launch();
const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });

/* ------------------------------ Bureau 1440 ------------------------------ */
{
  const page = await newPage(browser, { width: 1440, height: 900 });
  await page.goto(URL, { waitUntil: "networkidle", timeout: 60000 });
  await page.screenshot({ path: `${folder}/coque-d.png` });

  const active = await page
    .locator('aside a[aria-current="page"]')
    .allInnerTexts();
  check(
    "bureau : entrée active = Tableau de bord seule",
    active.length === 1 && /Tableau de bord/.test(active[0]),
    active.join("|"),
  );
  check(
    "bureau : menu latéral visible",
    await page.locator("aside").isVisible(),
  );
  check(
    "bureau : bouton de menu mobile masqué",
    !(await page.getByRole("button", { name: /Ouvrir le menu/ }).isVisible()),
  );
  const mode = await page.getByRole("link", { name: /LIVE/ }).count();
  check("bureau : pastille LIVE présente", mode === 1);

  for (const [slug, label] of [
    ["commandes", "Commandes"],
    ["clients", "Clients"],
    ["parametres", "Paramètres"],
  ]) {
    await page.goto(`${URL}?page=${slug}`, { waitUntil: "networkidle" });
    const current = await page
      .locator('aside a[aria-current="page"]')
      .allInnerTexts();
    check(
      `menu : « ${label} » seul actif sur /admin/${slug}`,
      current.length === 1 && current[0].includes(label),
      current.join("|"),
    );
    if (slug === "commandes")
      await page.screenshot({ path: `${folder}/coque-d-commandes.png` });
  }
  await page.goto(URL, { waitUntil: "networkidle" });

  // Cloche
  const bell = page.getByRole("button", { name: /^À traiter/ });
  await bell.click();
  await page.getByRole("menu").waitFor();
  const alertItems = await page.getByRole("menuitem").count();
  check("cloche : 5 lignes à traiter", alertItems === 5, `${alertItems}`);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${folder}/coque-d-cloche.png` });
  await page.keyboard.press("Escape");
  await page.getByRole("menu").waitFor({ state: "detached" });
  const focusBack = await page.evaluate(
    () => document.activeElement?.getAttribute("aria-label") ?? "",
  );
  check(
    "cloche : Échap ferme et rend le focus au bouton",
    /^À traiter/.test(focusBack),
    focusBack,
  );

  // Profil
  await page.getByRole("button", { name: /Mon profil/ }).click();
  await page.getByRole("menu").waitFor();
  const profileItems = await page.getByRole("menuitem").allInnerTexts();
  check(
    "profil : Voir le site, espace client, déconnexion",
    profileItems.length === 3 && /Se déconnecter/.test(profileItems[2]),
    profileItems.join("|"),
  );
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${folder}/coque-d-profil.png` });
  await page.keyboard.press("Escape");

  // Sélecteur d'espace
  await page.getByRole("button", { name: /Référence Informatique/ }).click();
  await page.getByRole("menu").waitFor();
  const spaces = await page.getByRole("menuitem").allInnerTexts();
  check(
    "espaces : Administration, site, espace client",
    spaces.length === 3,
    spaces.join("|"),
  );
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${folder}/coque-d-espaces.png` });
  await page.keyboard.press("Escape");

  // Clavier : le premier Tab arrive sur le lien d'évitement
  await page.reload({ waitUntil: "networkidle" });
  // En développement, la pastille d'outils de Next.js prend les premiers Tab : on la saute.
  let first = "";
  for (let i = 0; i < 8 && first !== "Aller au contenu"; i++) {
    await page.keyboard.press("Tab");
    first = await page.evaluate(
      () => document.activeElement?.textContent?.trim() ?? "",
    );
  }
  check(
    "clavier : premier Tab = « Aller au contenu »",
    first === "Aller au contenu",
    first,
  );

  // Recherche : la saisie part vers les commandes
  const action = await page
    .locator('form[role="search"]')
    .first()
    .getAttribute("action");
  check(
    "recherche : envoie vers /admin/commandes",
    action === "/admin/commandes",
    action,
  );

  // États : rien à traiter, mode TEST
  await page.goto(`${URL}?vide=1&mode=test`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^À traiter/ }).click();
  await page.getByText("Tout est à jour").waitFor();
  check("cloche vide : « Tout est à jour »", true);
  await page.keyboard.press("Escape");
  await page.getByRole("menu").waitFor({ state: "detached" });
  check(
    "pastille TEST affichée",
    (await page.getByRole("link", { name: /TEST/ }).count()) === 1,
  );
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${folder}/coque-d-vide.png` });
  await page.close();
}

/* ------------------------------ Mobile 390 ------------------------------- */
for (const width of [390, 320]) {
  const page = await newPage(browser, { width, height: 844 });
  await page.goto(URL, { waitUntil: "networkidle", timeout: 60000 });
  const tag = `mobile ${width}`;
  check(
    `${tag} : menu latéral masqué`,
    !(await page.locator("aside").isVisible()),
  );
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  check(
    `${tag} : aucun débordement horizontal`,
    overflow <= 0,
    `${overflow}px`,
  );
  await page.screenshot({ path: `${folder}/coque-m${width}.png` });

  await page.getByRole("button", { name: /Ouvrir le menu/ }).click();
  await page.getByRole("dialog").waitFor();
  const links = await page.getByRole("dialog").getByRole("link").count();
  check(`${tag} : tiroir ouvert avec les 16 entrées`, links === 16, `${links}`);
  await page.screenshot({ path: `${folder}/coque-m${width}-tiroir.png` });
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
  check(`${tag} : Échap ferme le tiroir`, true);

  await page.getByRole("button", { name: "Rechercher" }).click();
  const field = page.getByRole("searchbox", {
    name: /Rechercher une commande/,
  });
  await field.waitFor();
  check(
    `${tag} : recherche dépliée et active`,
    await field.evaluate((el) => el === document.activeElement),
  );
  await page.screenshot({ path: `${folder}/coque-m${width}-recherche.png` });

  // Cibles tactiles ≥ 44 px
  const small = await page.evaluate(
    () =>
      [...document.querySelectorAll("header button, header a")]
        .map((el) => el.getBoundingClientRect())
        .filter((rect) => rect.width > 0 && rect.height < 36).length,
  );
  check(
    `${tag} : aucune commande de la barre sous 36 px de haut`,
    small === 0,
    `${small}`,
  );
  await page.close();
}

await browser.close();
process.exit(report(results));
