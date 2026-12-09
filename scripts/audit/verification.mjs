/**
 * Contrôle des pages publiques de vérification d'attestation (aucun envoi, aucune
 * écriture) : saisie, redirection du code recopié, attestation valide / révoquée /
 * inconnue, PDF, QR, absence de données de contact.
 *
 *   CODE_VALIDE=RI-2026-XXXXXX CODE_REVOQUE=RI-2026-YYYYYY EMAIL_SECRET=awa@exemple.com \
 *   BASE_URL=http://localhost:3100 node scripts/audit/verification.mjs [dossier]
 */
import { mkdirSync } from "node:fs";
import { BASE_URL, launch, newPage, report } from "./browser.mjs";

const folder = process.argv[2] ?? "scripts/audit/apres";
mkdirSync(folder, { recursive: true });
const valid = process.env.CODE_VALIDE;
const revoked = process.env.CODE_REVOQUE;
const secret = process.env.EMAIL_SECRET;
if (!valid) {
  console.error("CODE_VALIDE est requis.");
  process.exit(2);
}

const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });
const get = (path, init) =>
  fetch(BASE_URL + path, { redirect: "manual", ...init });

// --- HTTP -----------------------------------------------------------------
{
  const index = await get("/verification");
  check("saisie : 200", index.status === 200, `${index.status}`);
  const typed = `N° ${valid.toLowerCase().replaceAll("-", " ")}`;
  const redirect = await get(`/verification?code=${encodeURIComponent(typed)}`);
  check(
    "code recopié à la main : redirigé vers la page du bon code",
    redirect.status >= 300 &&
      redirect.status < 400 &&
      (redirect.headers.get("location") ?? "").endsWith(`/verification/${valid}`),
    `${redirect.status} ${redirect.headers.get("location")}`,
  );
  const bad = await get("/verification?code=bonjour");
  const badHtml = await bad.text();
  check(
    "code absurde : message d'erreur, pas de redirection",
    bad.status === 200 && badHtml.includes("n&#x27;est pas reconnu"),
    `${bad.status}`,
  );

  const page = await get(`/verification/${valid}`);
  const html = await page.text();
  check("attestation valide : 200", page.status === 200, `${page.status}`);
  check("attestation valide : annonce « authentique »", html.includes("Attestation authentique"));
  check("attestation valide : noindex", /name="robots"[^>]*noindex/.test(html) || html.includes("noindex"));
  if (secret) {
    check("aucun e-mail dans la page publique", !html.includes(secret));
  }

  const pdf = await get(`/api/attestations/${valid}/pdf`);
  const bytes = Buffer.from(await pdf.arrayBuffer());
  check(
    "PDF : 200, application/pdf, %PDF",
    pdf.status === 200 &&
      (pdf.headers.get("content-type") ?? "").includes("application/pdf") &&
      bytes.subarray(0, 5).toString("latin1") === "%PDF-",
    `${pdf.status} ${pdf.headers.get("content-type")} ${bytes.length} o`,
  );
  if (secret) {
    check("aucun e-mail dans le PDF", !bytes.toString("latin1").includes(secret));
  }
  const dl = await get(`/api/attestations/${valid}/pdf?download=1`);
  check(
    "PDF : en-tête de téléchargement",
    (dl.headers.get("content-disposition") ?? "").startsWith("attachment"),
    dl.headers.get("content-disposition") ?? "",
  );

  const svg = await get(`/api/attestations/${valid}/qr`);
  check("QR : SVG", svg.status === 200 && (svg.headers.get("content-type") ?? "").includes("image/svg+xml"));
  const png = await get(`/api/attestations/${valid}/qr?format=png`);
  const pngBytes = Buffer.from(await png.arrayBuffer());
  check("QR : PNG", png.status === 200 && pngBytes.subarray(1, 4).toString("latin1") === "PNG");

  const unknown = await get("/verification/RI-2026-AAAAAA");
  const unknownHtml = await unknown.text();
  check("code inconnu : page claire", unknown.status === 200 && unknownHtml.includes("Code introuvable"));
  const unknownPdf = await get("/api/attestations/RI-2026-AAAAAA/pdf");
  check("code inconnu : PDF 404", unknownPdf.status === 404, `${unknownPdf.status}`);
  const garbagePdf = await get("/api/attestations/n-importe-quoi/pdf");
  check("code mal formé : PDF 404", garbagePdf.status === 404, `${garbagePdf.status}`);
  const garbageQr = await get("/api/attestations/n-importe-quoi/qr");
  check("code mal formé : QR 400", garbageQr.status === 400, `${garbageQr.status}`);

  if (revoked) {
    const page2 = await get(`/verification/${revoked}`);
    const html2 = await page2.text();
    check("révoquée : page « non valide »", page2.status === 200 && html2.includes("Attestation non valide"));
    const pdf2 = await get(`/api/attestations/${revoked}/pdf`);
    check("révoquée : PDF 410", pdf2.status === 410, `${pdf2.status}`);
  }
}

// --- Navigateur : débordement et captures -----------------------------------
const browser = await launch();
for (const width of [320, 390, 1440]) {
  const urls = [
    ["valide", `/verification/${valid}`],
    ["saisie", "/verification"],
    ["inconnu", "/verification/RI-2026-AAAAAA"],
    ...(revoked ? [["revoquee", `/verification/${revoked}`]] : []),
  ];
  for (const [label, path] of urls) {
    const page = await newPage(browser, { width, height: 844 });
    await page.goto(BASE_URL + path, { waitUntil: "networkidle", timeout: 60000 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    check(`${label} @${width} : aucun débordement`, overflow <= 0, `${overflow}px`);
    if (width !== 320) {
      await page.screenshot({ path: `${folder}/verification-${label}-${width}.png`, fullPage: true });
    }
    await page.close();
  }
}
await browser.close();
process.exit(report(results));
