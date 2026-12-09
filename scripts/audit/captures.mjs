/**
 * Captures d'écran de pages (téléphone et ordinateur) pour comparer avant/après.
 *
 *   BASE_URL=http://localhost:3000 node scripts/audit/captures.mjs <dossier> [chemin ...]
 *
 * FULL=1 : page entière (défilement compris).
 *
 * Sans chemin : les pages publiques principales. Un chemin peut être
 * « nom=/chemin » pour choisir le nom du fichier.
 */
import { mkdirSync } from "node:fs";
import { BASE_URL, VIEWPORTS, launch, newPage } from "./browser.mjs";

const [folder, ...rest] = process.argv.slice(2);
if (!folder) {
  console.error(
    "Usage : node scripts/audit/captures.mjs <dossier> [nom=/chemin ...]",
  );
  process.exit(2);
}
mkdirSync(folder, { recursive: true });

const DEFAULTS = [
  "accueil=/",
  "boutique=/boutique",
  "services=/services",
  "a-propos=/a-propos",
  "contact=/contact",
  "faq=/faq",
  "connexion=/connexion",
  "inscription=/inscription",
  "pack-windows=/pack-activation-windows11et10-et-office365-a-vie",
  "pack-mac=/pack-activation-office-2024-mac-a-vie",
  "commande-windows=/commande/pack-activation-windows11et10-et-office365-a-vie",
];

const entries = (rest.length ? rest : DEFAULTS).map((entry) => {
  // « nom=/chemin?a=b » : on coupe au premier « = » seulement.
  const cut = entry.startsWith("/") ? -1 : entry.indexOf("=");
  return cut === -1
    ? { name: entry.replace(/\W+/g, "-"), path: entry }
    : { name: entry.slice(0, cut), path: entry.slice(cut + 1) };
});

const browser = await launch();
for (const { name, path } of entries) {
  for (const [tag, size] of [
    ["m", "390"],
    ["d", "1440"],
  ]) {
    const page = await newPage(browser, VIEWPORTS[size]);
    try {
      await page.goto(BASE_URL + path, {
        waitUntil: "networkidle",
        timeout: 60000,
      });
      await page.waitForTimeout(500);
      await page.screenshot({
        path: `${folder}/${name}-${tag}.png`,
        fullPage: process.env.FULL === "1",
      });
      console.log(`capture ${name} ${tag}`);
    } catch (error) {
      console.log(`ÉCHEC ${name} ${tag} : ${error.message.slice(0, 80)}`);
    }
    await page.close();
  }
}
await browser.close();
