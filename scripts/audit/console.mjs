/**
 * Échoue si une page produit une erreur dans la console du navigateur : erreur
 * d'hydratation (texte différent entre serveur et navigateur), exception, 404
 * de ressource. Lecture seule, aucun envoi.
 *
 *   BASE_URL=http://localhost:3000 node scripts/audit/console.mjs [chemin ...]
 *
 * Sans chemin : les pages publiques et les fixtures hors production.
 */
import { BASE_URL, launch, newPage, report } from "./browser.mjs";

const DEFAULT_PATHS = [
  "/",
  "/boutique",
  "/boutique/pack-formations-completes-office-ia",
  "/services",
  "/a-propos",
  "/contact",
  "/faq",
  "/connexion",
  "/inscription",
  "/mot-de-passe-oublie",
  "/commande/suivi",
  "/commande/retour",
  "/pack-activation-windows11et10-et-office365-a-vie",
  "/pack-activation-office-2024-mac-a-vie",
  "/commande/pack-activation-windows11et10-et-office365-a-vie",
  "/dev/commande-etats",
  "/dev/espace-client",
  "/dev/espace-client?etat=vide",
  "/dev/espace-client?etat=attente&onglet=commandes",
  "/dev/admin-kit",
  "/dev/admin-dashboard",
  "/dev/admin-dashboard?etat=vide",
];

const paths = process.argv.slice(2).length
  ? process.argv.slice(2)
  : DEFAULT_PATHS;

const browser = await launch();
const results = [];

for (const path of paths) {
  for (const width of [390, 1280]) {
    const page = await newPage(browser, { width, height: 844 });
    const problems = [];
    page.on("console", (message) => {
      if (message.type() !== "error") return;
      // Le blocage volontaire du pixel Meta et de GTM produit des échecs de réseau : normal.
      // Les scripts /_vercel/ (Analytics) n'existent que sur Vercel, pas sur un serveur local.
      if (
        /ERR_FAILED|net::ERR_BLOCKED|Failed to load resource|\/_vercel\//.test(
          message.text(),
        )
      )
        return;
      problems.push(message.text().split("\n")[0].slice(0, 160));
    });
    page.on("pageerror", (error) =>
      problems.push(String(error).split("\n")[0].slice(0, 160)),
    );
    await page.goto(BASE_URL + path, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(600);
    results.push({
      name: `${path} @${width}`,
      ok: problems.length === 0,
      detail: problems.join(" | "),
    });
    await page.close();
  }
}

await browser.close();
process.exit(report(results));
