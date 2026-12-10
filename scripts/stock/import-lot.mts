/**
 * Importe un « lot mixte » de licences et de codes dans le stock de l'assistant, depuis les trois PDF
 * du lot : Lot-N-codes-activation.pdf (codes à 4 chiffres), Lot-N-en-ligne.pdf, Lot-N-hors-ligne.pdf.
 *
 * Par défaut : À BLANC (aucune écriture). Rien n'est affiché en clair : seulement des quantités.
 *
 *   node --env-file=.env --conditions=react-server --import tsx scripts/stock/import-lot.mts \
 *     --dir "C:/Users/HP/Desktop/Business - Reference Informatique/RI LICENCES/Lots mixtes" --lot 2 \
 *     [--verify-edn "C:/Expertdunumerique/.env.local"]   contrôle en LECTURE SEULE chez Expert du Numérique
 *     [--apply]                                          écrit dans le stock (migration appliquée requise)
 *     [--only-unused]                                    avec --apply : n'importe que les valeurs jamais utilisées
 *
 * Nécessite pdfjs-dist (non enregistré dans le projet) :  npm install --no-save pdfjs-dist
 * Les licences hors ligne ne sont pas stockées chez Expert du Numérique (l'application les vérifie par
 * signature) : on ne contrôle donc que leur forme et leurs doublons.
 */
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { prisma } from "../../lib/prisma/client";
import { extractValues, KIND_LABELS, STOCK_KINDS, type StockKind } from "../../lib/stock/rules";
import { importStock } from "../../lib/stock/server";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

const dir = arg("dir");
const lot = arg("lot");
if (!dir || !lot) {
  console.error('Usage : --dir "<dossier Lots mixtes>" --lot <numéro> [--verify-edn <.env.local d\'EDN>] [--apply]');
  process.exit(2);
}

const FILES: Record<StockKind, string> = {
  CODE_4: `Lot-${lot}-codes-activation.pdf`,
  LICENCE_EN_LIGNE: `Lot-${lot}-en-ligne.pdf`,
  LICENCE_HORS_LIGNE: `Lot-${lot}-hors-ligne.pdf`,
};

async function pdfText(file: string): Promise<string> {
  let pdfjs: { getDocument: (o: unknown) => { promise: Promise<{ numPages: number; getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: { str: string }[] }> }> }> } };
  try {
    pdfjs = await import(path.join(process.cwd(), "node_modules", "pdfjs-dist", "legacy", "build", "pdf.mjs").replace(/\\/g, "/").replace(/^([A-Za-z]):/, "file:///$1:"));
  } catch {
    throw new Error("pdfjs-dist est absent : npm install --no-save pdfjs-dist");
  }
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: true }).promise;
  let text = "";
  for (let p = 1; p <= doc.numPages; p += 1) {
    text += ` ${(await (await doc.getPage(p)).getTextContent()).items.map((item) => item.str).join(" ")}`;
  }
  return text;
}

const found: Record<StockKind, string[]> = { CODE_4: [], LICENCE_EN_LIGNE: [], LICENCE_HORS_LIGNE: [] };
console.log(`Lot mixte ${lot} — dossier : ${dir}\n`);
for (const kind of STOCK_KINDS) {
  const file = path.join(dir, FILES[kind]);
  if (!existsSync(file)) {
    console.error(`MANQUANT : ${FILES[kind]}`);
    process.exit(1);
  }
  found[kind] = extractValues(await pdfText(file), kind);
  const flagOk = found[kind].length === 50 ? "OK  " : "ATTENTION";
  console.log(`${flagOk} ${KIND_LABELS[kind].label.padEnd(32)} ${String(found[kind].length).padStart(3)} valeurs uniques  (${FILES[kind]})`);
}
const total = STOCK_KINDS.reduce((sum, kind) => sum + found[kind].length, 0);
const cross = new Set(STOCK_KINDS.flatMap((kind) => found[kind]));
console.log(`\nTotal : ${total} valeurs · ${cross.size === total ? "aucun recoupement entre les types" : "ATTENTION : recoupement entre types"}`);

/* ------------------------------------------------------------ déjà dans le stock ? */
try {
  const existing = await prisma.stockItem.findMany({
    where: { OR: STOCK_KINDS.map((kind) => ({ kind, value: { in: found[kind] } })) },
    select: { kind: true },
  });
  console.log(`Déjà présentes dans le stock : ${existing.length}`);
} catch {
  console.log("Stock : table non créée pour l'instant (migration pas encore appliquée).");
}

/* ------------------------------------------------------------ contrôle chez Expert du Numérique (lecture seule) */
let usedCodes = new Set<string>();
let usedOnline = new Set<string>();
const ednEnv = arg("verify-edn");
if (ednEnv) {
  const env = Object.fromEntries(
    readFileSync(ednEnv, "utf8")
      .split(/\r?\n/)
      .filter((line) => line && !line.trim().startsWith("#") && line.includes("="))
      .map((line) => [line.slice(0, line.indexOf("=")).trim(), line.slice(line.indexOf("=") + 1).trim()]),
  );
  const edn = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  const codes = await edn.from("partner_client_codes").select("access_code, partner_slug, license_key, claimed_at").in("access_code", found.CODE_4);
  const codeRows = codes.data ?? [];
  const bySlug = codeRows.reduce<Record<string, number>>((m, r) => ({ ...m, [r.partner_slug]: (m[r.partner_slug] ?? 0) + 1 }), {});
  console.log("\nContrôle chez Expert du Numérique (lecture seule) :");
  const attached = codeRows.map((r) => r.license_key).filter(Boolean) as string[];
  const attachedAct = attached.length ? await edn.from("expert_license_activations").select("license_key").in("license_key", attached) : { data: [] as { license_key: string }[] };
  const usedKeys = new Set((attachedAct.data ?? []).map((a) => a.license_key));
  usedCodes = new Set(codeRows.filter((r) => r.license_key && usedKeys.has(r.license_key)).map((r) => String(r.access_code)));
  const onlineSet = new Set(found.LICENCE_EN_LIGNE);
  console.log(`  codes à 4 chiffres : ${codeRows.length}/${found.CODE_4.length} connus · licence attachée activée sur une machine (= code UTILISÉ) : ${usedCodes.size} · inconnus de leur base : ${found.CODE_4.length - codeRows.length} · espaces : ${JSON.stringify(bySlug)}`);

  const online = await edn.from("expert_licenses").select("license_key, revoked").in("license_key", found.LICENCE_EN_LIGNE);
  const onlineRows = online.data ?? [];
  const activations = await edn.from("expert_license_activations").select("license_key").in("license_key", found.LICENCE_EN_LIGNE);
  usedOnline = new Set((activations.data ?? []).map((r) => String(r.license_key)));
  console.log(`  licences en ligne  : ${onlineRows.length}/${found.LICENCE_EN_LIGNE.length} connues · révoquées : ${onlineRows.filter((r) => r.revoked).length} · déjà activées : ${usedOnline.size}`);
  console.log(`  => LOT ${usedCodes.size === 0 && usedOnline.size === 0 ? "NEUF (aucune valeur utilisée)" : "DÉJÀ ENTAMÉ : " + usedCodes.size + " code(s) et " + usedOnline.size + " licence(s) en ligne utilisés"}`);

  const archive = await edn.from("offline_license_archive").select("license_key").in("license_key", found.LICENCE_HORS_LIGNE);
  console.log(`  licences hors ligne : ${(archive.data ?? []).length}/${found.LICENCE_HORS_LIGNE.length} dans l'archive d'émission (non vérifiables en base : contrôle par signature dans l'application)`);
}

/* ------------------------------------------------------------ écriture */
if (flag("apply")) {
  const skip = flag("only-unused") ? new Set([...usedCodes, ...usedOnline]) : new Set<string>();
  const items = STOCK_KINDS.flatMap((kind) => found[kind].filter((value) => !skip.has(value)).map((value) => ({ kind, value })));
  if (skip.size > 0) console.log(`
${skip.size} valeur(s) déjà utilisée(s) ignorée(s) (--only-unused).`);
  const result = await importStock(items, `Lot mixte ${lot}`);
  console.log(`\nIMPORT : ${result.added} ajoutées, ${result.ignored} déjà présentes.`);
} else {
  console.log("\nÀ BLANC : rien n'a été écrit. Ajoutez --apply pour importer.");
}
await prisma.$disconnect();
