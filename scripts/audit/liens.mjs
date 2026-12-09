/**
 * Contrôle des liens : parcourt le plan du site (/sitemap.xml), puis tous les
 * liens internes trouvés sur ces pages, et échoue sur toute adresse qui répond
 * 404 ou 5xx. Lecture seule (GET) : aucune commande, aucun envoi.
 *
 *   BASE_URL=https://www.reference-informatique.com node scripts/audit/liens.mjs
 */
import { BASE_URL } from "./browser.mjs";

const results = [];
const seen = new Map();

async function status(path) {
  if (seen.has(path)) return seen.get(path);
  const promise = fetch(BASE_URL + path, {
    redirect: "manual",
    headers: { "user-agent": "audit-liens" },
  })
    .then((response) => response.status)
    .catch(() => 0);
  seen.set(path, promise);
  return promise;
}

const sitemap = await (await fetch(`${BASE_URL}/sitemap.xml`)).text();
const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => {
  const url = new URL(match[1]);
  return url.pathname;
});
results.push({
  name: `plan du site : ${pages.length} pages`,
  ok: pages.length > 10,
});

const links = new Set();
for (const path of pages) {
  const code = await status(path);
  results.push({
    name: `page ${path}`,
    ok: code === 200,
    detail: code === 200 ? undefined : `HTTP ${code}`,
  });
  if (code !== 200) continue;
  const html = await (await fetch(BASE_URL + path)).text();
  for (const match of html.matchAll(
    /<a [^>]*href="(\/[^"#?]*)(?:[?#][^"]*)?"/g,
  ))
    links.add(match[1]);
}

for (const path of [...links].filter((link) => !pages.includes(link))) {
  const code = await status(path);
  const ok = code >= 200 && code < 400;
  results.push({
    name: `lien ${path}`,
    ok,
    detail: ok ? undefined : `HTTP ${code}`,
  });
}

const failures = results.filter((result) => !result.ok);
for (const result of failures)
  console.log(`ÉCHEC ${result.name} — ${result.detail ?? ""}`);
console.log(
  `${results.length - failures.length}/${results.length} contrôles réussis (${links.size} liens internes distincts).`,
);
process.exit(failures.length === 0 ? 0 : 1);
