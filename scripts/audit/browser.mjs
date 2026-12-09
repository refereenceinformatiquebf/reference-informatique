/**
 * Outils communs aux scripts d'audit (navigateur automatisé).
 *
 * playwright-core n'est pas une dépendance du projet : on réutilise celui du
 * projet voisin (Expert du Numérique) et un Chromium déjà installé. Chemins
 * modifiables par PLAYWRIGHT_CORE et CHROMIUM_PATH.
 *
 * Règles de ces scripts : jamais de vraie commande, jamais d'e-mail, jamais de
 * pixel publicitaire (les requêtes vers Facebook sont bloquées).
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const PLAYWRIGHT_CORE =
  process.env.PLAYWRIGHT_CORE ??
  "C:/Expertdunumerique/node_modules/playwright-core";

const CHROMIUM_PATH =
  process.env.CHROMIUM_PATH ??
  `${process.env.LOCALAPPDATA}/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe`;

export const BASE_URL = (
  process.env.BASE_URL ?? "http://localhost:3000"
).replace(/\/$/, "");

export const VIEWPORTS = {
  "320": { width: 320, height: 640 },
  "390": { width: 390, height: 844 },
  "768": { width: 768, height: 1024 },
  "1280": { width: 1280, height: 800 },
  "1440": { width: 1440, height: 900 },
};

export async function launch() {
  const { chromium } = require(PLAYWRIGHT_CORE);
  return chromium.launch({ executablePath: CHROMIUM_PATH });
}

/** Page neuve : pixel Meta bloqué (aucun événement publicitaire factice). */
export async function newPage(browser, viewport, options = {}) {
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: options.scale ?? 1,
  });
  await page.route(/facebook\.(com|net)|fbevents|googletagmanager/, (route) =>
    route.abort(),
  );
  return page;
}

export function report(results) {
  const failures = results.filter((result) => !result.ok);
  for (const result of results) {
    console.log(`${result.ok ? "OK  " : "ÉCHEC"} ${result.name}${result.detail ? " — " + result.detail : ""}`);
  }
  console.log(
    `\n${results.length - failures.length}/${results.length} contrôles réussis.`,
  );
  return failures.length === 0 ? 0 : 1;
}
