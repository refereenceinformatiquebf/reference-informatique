/**
 * Captures rapides de pages (pleine page) et mesure du débordement horizontal.
 *   BASE_URL=http://localhost:3100 node scripts/audit/apercu-pages.mjs <dossier> "nom|/chemin|largeur" …
 */
import { BASE_URL, launch, newPage } from "./browser.mjs";
const [out, ...targets] = process.argv.slice(2);
const browser = await launch();
for (const target of targets) {
  const [name, path, width] = target.split("|");
  const page = await newPage(browser, { width: Number(width), height: 900 });
  await page.goto(BASE_URL + path, { waitUntil: "networkidle", timeout: 60000 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
  console.log(name, "débordement", overflow + "px");
  await page.close();
}
await browser.close();
