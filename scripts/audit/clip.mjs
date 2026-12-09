/**
 * Capture d'une zone d'une page (pour relire un détail à l'échelle réelle).
 *
 *   DARK=1 : thème sombre.
 *   BASE_URL=... node scripts/audit/clip.mjs <chemin> <fichier.png> <largeur> <y> <hauteur> [x]
 */
import { BASE_URL, launch, newPage } from "./browser.mjs";

const [path, file, width, y, height, x = "0"] = process.argv.slice(2);
const browser = await launch();
const page = await newPage(browser, { width: Number(width), height: 900 });
if (process.env.DARK === "1") await page.emulateMedia({ colorScheme: "dark" });
await page.goto(BASE_URL + path, { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(400);
await page.screenshot({
  path: file,
  fullPage: true,
  clip: {
    x: Number(x),
    y: Number(y),
    width: Number(width),
    height: Number(height),
  },
});
await browser.close();
console.log("ok", file);
