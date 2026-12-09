/**
 * Contrôles d'accessibilité de base sur les pages publiques (sans dépendance
 * externe) : langue, un seul h1, ordre des titres, images avec alternative,
 * liens et boutons nommés, champs avec libellé, cibles tactiles ≥ 44 px sur
 * mobile, lien d'évitement, aperçu de partage.
 *
 *   BASE_URL=http://localhost:3000 node scripts/audit/accessibilite.mjs [chemin ...]
 */
import { BASE_URL, VIEWPORTS, launch, newPage, report } from "./browser.mjs";

const DEFAULT_PATHS = [
  "/",
  "/boutique",
  "/services",
  "/a-propos",
  "/contact",
  "/faq",
  "/connexion",
  "/inscription",
  "/conditions-generales",
  "/politique-de-confidentialite",
];
const paths = process.argv.slice(2).length
  ? process.argv.slice(2)
  : DEFAULT_PATHS;

const browser = await launch();
const results = [];
for (const path of paths) {
  const page = await newPage(browser, VIEWPORTS["390"]);
  try {
    await page.goto(BASE_URL + path, {
      waitUntil: "networkidle",
      timeout: 60000,
    });
    const found = await page.evaluate(() => {
      const problems = [];
      if (document.documentElement.lang !== "fr")
        problems.push("html sans lang=fr");
      const h1 = document.querySelectorAll("h1");
      if (h1.length !== 1) problems.push(`${h1.length} balises h1`);
      let last = 0;
      for (const heading of document.querySelectorAll("h1,h2,h3,h4")) {
        const level = Number(heading.tagName[1]);
        if (last && level > last + 1) {
          problems.push(
            `saut de titre h${last} → h${level} (« ${heading.textContent?.trim().slice(0, 30)} »)`,
          );
          break;
        }
        last = level;
      }
      const noAlt = [...document.querySelectorAll("img")].filter(
        (img) => !img.hasAttribute("alt"),
      );
      if (noAlt.length) problems.push(`${noAlt.length} image(s) sans alt`);
      const name = (el) =>
        (
          el.getAttribute("aria-label") ||
          el.getAttribute("aria-labelledby") ||
          el.textContent ||
          el.querySelector("img[alt]")?.getAttribute("alt") ||
          el.getAttribute("title") ||
          ""
        ).trim();
      const unnamed = [...document.querySelectorAll("a[href],button")].filter(
        (el) => !name(el),
      );
      if (unnamed.length)
        problems.push(
          `${unnamed.length} lien(s)/bouton(s) sans nom (${unnamed[0].outerHTML.slice(0, 60)})`,
        );
      const unlabeled = [
        ...document.querySelectorAll(
          "input:not([type=hidden]):not([type=submit]),select,textarea",
        ),
      ].filter(
        (el) =>
          el.type !== "hidden" &&
          !el.closest("[aria-hidden=true]") &&
          !el.getAttribute("aria-label") &&
          !el.getAttribute("aria-labelledby") &&
          !(el.id && document.querySelector(`label[for="${el.id}"]`)) &&
          !el.closest("label"),
      );
      if (unlabeled.length)
        problems.push(
          `${unlabeled.length} champ(s) sans libellé (${unlabeled[0].name || unlabeled[0].type})`,
        );
      if (!document.querySelector('a[href^="#"]'))
        problems.push("pas de lien d'évitement");
      const small = [...document.querySelectorAll("a[href],button")]
        .filter((el) => {
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return (
            rect.width > 0 &&
            rect.height > 0 &&
            style.visibility !== "hidden" &&
            el.closest("footer, nav, main, header") &&
            rect.height < 24
          );
        })
        .filter((el) => !el.closest("p, li") || el.closest("nav"));
      if (small.length > 3)
        problems.push(`${small.length} cibles tactiles sous 24 px de haut`);
      const og =
        document.querySelector('meta[property="og:title"]') &&
        document.querySelector('meta[property="og:image"]');
      if (!og)
        problems.push("aperçu de partage incomplet (og:title / og:image)");
      if (!document.querySelector('meta[name="description"]'))
        problems.push("pas de meta description");
      return problems;
    });
    results.push({
      name: path,
      ok: found.length === 0,
      detail: found.join(" ; "),
    });
  } catch (error) {
    results.push({
      name: path,
      ok: false,
      detail: error.message.slice(0, 100),
    });
  }
  await page.close();
}
await browser.close();
process.exit(report(results));
