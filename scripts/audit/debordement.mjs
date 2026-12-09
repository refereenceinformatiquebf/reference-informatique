/**
 * Échoue si une page déborde horizontalement (largeur du contenu > largeur de
 * l'écran) à 320, 390, 768, 1280 et 1440 px.
 *
 *   BASE_URL=http://localhost:3000 node scripts/audit/debordement.mjs [chemin ...]
 */
import { BASE_URL, VIEWPORTS, launch, newPage, report } from "./browser.mjs";

// /mentions-legales n'est pas listée : la page répond 404 tant que les informations
// légales ne sont pas saisies dans Administration > Paramètres (voulu, voir la page).
const DEFAULT_PATHS = [
  "/",
  "/boutique",
  "/services",
  "/a-propos",
  "/contact",
  "/faq",
  "/connexion",
  "/inscription",
  "/mot-de-passe-oublie",
  "/conditions-generales",
  "/politique-de-confidentialite",
  "/pack-activation-windows11et10-et-office365-a-vie",
  "/pack-activation-office-2024-mac-a-vie",
  "/commande/pack-activation-windows11et10-et-office365-a-vie",
  "/commande/pack-activation-office-2024-mac-a-vie",
];

const paths = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_PATHS;
const sizes = ["320", "390", "768", "1280", "1440"];

const browser = await launch();
const results = [];
for (const path of paths) {
  for (const size of sizes) {
    const page = await newPage(browser, VIEWPORTS[size]);
    try {
      const response = await page.goto(BASE_URL + path, {
        waitUntil: "networkidle",
        timeout: 60000,
      });
      const status = response?.status() ?? 0;
      const { scrollWidth, innerWidth, culprit } = await page.evaluate(() => {
        const width = document.documentElement.clientWidth;
        let worst = null;
        for (const element of document.querySelectorAll("body *")) {
          const rect = element.getBoundingClientRect();
          if (rect.right > width + 1 && rect.width > 0) {
            // Un élément dans un conteneur qui défile lui-même n'est pas un défaut.
            let parent = element.parentElement;
            let scrolls = false;
            while (parent && parent !== document.body) {
              const overflow = getComputedStyle(parent).overflowX;
              if (overflow === "auto" || overflow === "scroll" || overflow === "hidden") {
                scrolls = true;
                break;
              }
              parent = parent.parentElement;
            }
            if (!scrolls && (!worst || rect.right > worst.right)) {
              worst = {
                right: Math.round(rect.right),
                tag: element.tagName.toLowerCase(),
                cls: String(element.className).slice(0, 60),
              };
            }
          }
        }
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: width,
          culprit: worst,
        };
      });
      const ok = status < 400 && scrollWidth <= innerWidth + 1;
      results.push({
        name: `${path} @${size}`,
        ok,
        detail: ok
          ? undefined
          : status >= 400
            ? `HTTP ${status}`
            : `largeur ${scrollWidth} > ${innerWidth}${culprit ? ` (${culprit.tag}.${culprit.cls} → ${culprit.right}px)` : ""}`,
      });
    } catch (error) {
      results.push({ name: `${path} @${size}`, ok: false, detail: error.message.slice(0, 90) });
    }
    await page.close();
  }
}
await browser.close();
process.exit(report(results));
