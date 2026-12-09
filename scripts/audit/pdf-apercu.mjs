/**
 * Aperçu visuel de PDF : rend la première page de chaque fichier en image (PNG),
 * pour vérifier à l'œil une attestation ou un reçu. Hors production, lecture seule.
 *
 * Nécessite pdfjs-dist (non enregistré dans le projet) :
 *   npm install --no-save pdfjs-dist
 *
 *   node scripts/audit/pdf-apercu.mjs <dossier-sortie> fichier1.pdf [fichier2.pdf …]
 */
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const PLAYWRIGHT_CORE =
  process.env.PLAYWRIGHT_CORE ??
  "C:/Expertdunumerique/node_modules/playwright-core";
const CHROMIUM_PATH =
  process.env.CHROMIUM_PATH ??
  `${process.env.LOCALAPPDATA}/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe`;

const [outDir, ...files] = process.argv.slice(2);
if (!outDir || files.length === 0) {
  console.error("Usage : node pdf-apercu.mjs <dossier-sortie> <fichier.pdf>…");
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });

const pdfjs = pathToFileURL(
  path.join(here, "../../node_modules/pdfjs-dist/legacy/build/pdf.mjs"),
).href;
const worker = pathToFileURL(
  path.join(here, "../../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"),
).href;

const htmlPath = path.join(here, "_pdf-apercu.html");
writeFileSync(
  htmlPath,
  `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#fff">
<script type="module">
import * as pdfjs from ${JSON.stringify(pdfjs)};
pdfjs.GlobalWorkerOptions.workerSrc = ${JSON.stringify(worker)};
window.render = async (base64, scale) => {
  const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const doc = await pdfjs.getDocument({ data }).promise;
  const page = await doc.getPage(1);
  const viewport = page.getViewport({ scale });
  const canvas = document.getElementById("c") || document.body.appendChild(Object.assign(document.createElement("canvas"), { id: "c" }));
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
  return { pages: doc.numPages, width: viewport.width, height: viewport.height };
};
window.ready = true;
</script></body>`,
);

const { chromium } = require(PLAYWRIGHT_CORE);
const browser = await chromium.launch({
  executablePath: CHROMIUM_PATH,
  args: ["--allow-file-access-from-files"],
});
try {
  for (const file of files) {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(htmlPath).href);
    await page.waitForFunction(() => window.ready === true, null, {
      timeout: 30000,
    });
    const base64 = readFileSync(file).toString("base64");
    const info = await page.evaluate(
      ([data, scale]) => window.render(data, scale),
      [base64, 1.6],
    );
    const target = path.join(outDir, `${path.basename(file, ".pdf")}.png`);
    await page.locator("canvas").screenshot({ path: target });
    console.log(`${target} (${info.pages} page, ${Math.round(info.width)}×${Math.round(info.height)})`);
    await page.close();
  }
} finally {
  await browser.close();
  rmSync(htmlPath, { force: true });
}
