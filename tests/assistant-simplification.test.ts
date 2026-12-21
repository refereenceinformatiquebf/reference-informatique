/**
 * Fenêtre de correction de 24 h d'une fiche client WhatsApp (règle pure), distribution de licences sans
 * coordonnées du client, formulaire simplifié (lecture du code). Aucune base. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  ASSISTANT_EDIT_WINDOW_MS,
  EDIT_LOCKED_MESSAGE,
  canEditClient,
  editStatus,
  editTimeLeftLabel,
  editTimeLeftMs,
} from "../lib/whatsapp-clients/rules";

const read = (file: string) =>
  readFileSync(path.join(__dirname, "..", file), "utf8");

const H = 3_600_000;
const CREATED = new Date("2026-12-10T08:00:00.000Z");
const at = (ms: number) => new Date(CREATED.getTime() + ms);
const fiche = { createdById: "assist-1", createdAt: CREATED };
const alex = { id: "assist-1", role: "ASSISTANT" as const };
const other = { id: "assist-2", role: "ASSISTANT" as const };
const owner = { id: "admin-1", role: "ADMIN" as const };
const customer = { id: "client-1", role: "CLIENT" as const };

describe("fenêtre de correction de 24 h", () => {
  it("dure exactement 24 heures", () => {
    assert.equal(ASSISTANT_EDIT_WINDOW_MS, 24 * H);
  });

  it("l'assistant peut modifier sa fiche jusqu'à 24 h après l'enregistrement, pas une seconde de plus", () => {
    assert.equal(canEditClient(alex, fiche, at(0)), true);
    assert.equal(
      canEditClient(alex, fiche, at(23 * H + 59 * 60_000 + 59_000)),
      true,
    );
    assert.equal(canEditClient(alex, fiche, at(24 * H - 1)), true);
    assert.equal(canEditClient(alex, fiche, at(24 * H)), false);
    assert.equal(canEditClient(alex, fiche, at(24 * H + 1)), false);
    assert.equal(canEditClient(alex, fiche, at(30 * 24 * H)), false);
  });

  it("le propriétaire modifie toujours, quel que soit l'âge de la fiche", () => {
    for (const ms of [0, 24 * H, 365 * 24 * H]) {
      assert.equal(canEditClient(owner, fiche, at(ms)), true, String(ms));
    }
  });

  it("un autre assistant ou un client ne modifient jamais, même dans la fenêtre", () => {
    assert.equal(canEditClient(other, fiche, at(H)), false);
    assert.equal(canEditClient(customer, fiche, at(H)), false);
    assert.equal(
      canEditClient(alex, { ...fiche, createdById: null }, at(H)),
      false,
    );
  });

  it("le temps restant ne devient jamais négatif", () => {
    assert.equal(editTimeLeftMs(fiche, at(H)), 23 * H);
    assert.equal(editTimeLeftMs(fiche, at(24 * H)), 0);
    assert.equal(editTimeLeftMs(fiche, at(48 * H)), 0);
  });

  it("l'étiquette du temps restant est lisible", () => {
    assert.equal(editTimeLeftLabel(5 * H + 12 * 60_000), "5 h 12");
    assert.equal(editTimeLeftLabel(3 * H), "3 h");
    assert.equal(editTimeLeftLabel(3 * H + 5 * 60_000), "3 h 05");
    assert.equal(editTimeLeftLabel(42 * 60_000), "42 min");
    assert.equal(editTimeLeftLabel(59_000), "moins d'une minute");
    assert.equal(editTimeLeftLabel(0), "moins d'une minute");
  });

  it("ce que la page montre : le temps restant dans la fenêtre, le verrou après, rien pour le propriétaire", () => {
    const inside = editStatus(alex, fiche, at(18 * H + 48 * 60_000));
    assert.equal(inside.allowed, true);
    assert.match(
      inside.note ?? "",
      /encore modifier cette fiche pendant 5 h 12/,
    );
    const outside = editStatus(alex, fiche, at(25 * H));
    assert.deepEqual(outside, { allowed: false, note: EDIT_LOCKED_MESSAGE });
    assert.match(EDIT_LOCKED_MESSAGE, /24 h/);
    assert.deepEqual(editStatus(owner, fiche, at(400 * H)), {
      allowed: true,
      note: null,
    });
  });
});

describe("fiche verrouillée : appliqué côté serveur ET à l'écran (lecture du code)", () => {
  const server = read("lib/whatsapp-clients/server.ts");

  it("modifier et archiver/rétablir passent tous deux par la règle, avec une horloge injectable", () => {
    const update = server.slice(
      server.indexOf("export async function updateClient"),
      server.indexOf("/** Archive (avec motif)"),
    );
    assert.match(update, /canEditClient\(actor, current, now\)/);
    assert.match(update, /code: "locked"/);
    assert.match(update, /now: Date = new Date\(\)/);
    const archive = server.slice(
      server.indexOf("export async function setArchived"),
      server.indexOf("/** Suppression définitive"),
    );
    assert.match(archive, /canEditClient\(actor, current, now\)/);
  });

  it("noter un contact et envoyer un e-mail ou un reçu ne sont pas des modifications de la fiche", () => {
    const contact = server.slice(
      server.indexOf("export async function noteContact"),
      server.indexOf("export async function getEmailsEnabled"),
    );
    assert.doesNotMatch(contact, /canEditClient/);
  });

  it("la fiche de l'assistant masque « Modifier » et l'archivage au-delà de 24 h, et la page de modification refuse", () => {
    const page = read("app/assistant/clients/[id]/page.tsx");
    assert.match(page, /edit=\{editStatus\(actor, client\)\}/);
    const form = read("app/assistant/clients/[id]/modifier/page.tsx");
    assert.match(form, /if \(!edit\.allowed\)/);
    const actions = read("components/whatsapp-clients/client-actions.tsx");
    assert.match(actions, /!archived && edit\.allowed/);
    assert.match(actions, /!edit\.allowed \? null/);
  });

  it("le propriétaire n'est jamais limité : sa page n'applique aucune fenêtre", () => {
    const admin = read("app/admin/clients-whatsapp/[id]/page.tsx");
    assert.doesNotMatch(admin, /editStatus/);
  });
});

describe("licences : aucune coordonnée du client à fournir (lecture du code)", () => {
  it("l'action ne refuse plus l'absence de client, seulement un nom d'un seul caractère", () => {
    const action = read("lib/actions/assistant/stock.ts");
    assert.doesNotMatch(action, /Indiquez le client|Indiquez le nom du client/);
    assert.match(action, /typed\.length === 1/);
    assert.match(action, /clientName = typed \|\| null/);
  });

  it("le tirage accepte un client absent (nom vide = null) et reste atomique", () => {
    const stock = read("lib/stock/server.ts");
    assert.match(stock, /clientName: string \| null/);
    assert.match(stock, /\|\| null/);
    assert.match(stock, /FOR UPDATE SKIP LOCKED/);
  });

  it("le formulaire n'impose ni nom ni téléphone ; le client est un volet facultatif replié", () => {
    const form = read("components/stock/stock-draw-form.tsx");
    assert.doesNotMatch(form, /required/);
    assert.match(form, /Pour un client précis \?/);
    assert.match(form, /\(facultatif\)/);
    assert.match(form, /label="Copier"/);
    assert.match(form, /select-all/);
  });

  it("une valeur sans client s'affiche proprement dans les historiques", () => {
    assert.match(
      read("components/stock/stock-history.tsx"),
      /Client non précisé/,
    );
    assert.match(
      read("components/admin/stock-admin-view.tsx"),
      /Client non précisé/,
    );
  });
});

describe("formulaire des clients WhatsApp (lecture du code)", () => {
  const form = read("components/whatsapp-clients/client-form.tsx");

  it("utilise son champ téléphone dédié, jamais le champ partagé du site (utilisé par le pack en publicité)", () => {
    assert.match(form, /from "@\/components\/whatsapp-clients\/phone-field"/);
    assert.doesNotMatch(form, /ui\/phone-input|PhoneInput/);
    const field = read("components/whatsapp-clients/phone-field.tsx");
    assert.match(field, /from "@\/lib\/phone"/);
    assert.match(field, /Pays du numéro/);
  });

  it("la date du paiement vaut aujourd'hui par défaut et reste modifiable (jamais dans le futur)", () => {
    assert.match(form, /useState\(values\.servedOn\)/);
    assert.match(form, /max=\{today\}/);
    assert.match(form, /Remettre aujourd&apos;hui/);
    const values = read("components/whatsapp-clients/form-values.ts");
    assert.match(values, /servedOn: today/);
  });

  it("le service se choisit d'un geste (pastilles) ou se saisit ; la note est facultative", () => {
    assert.match(form, /aria-label="Services fréquents"/);
    assert.match(form, /Note \(facultative\)/);
  });

  it("le champ partagé du site affiche le nom entier du pays : pays au-dessus du numéro, indicatif devant", () => {
    const shared = read("components/ui/phone-input.tsx");
    assert.match(shared, /aria-label="Indicatif du pays"/);
    assert.match(shared, /grid min-w-0 grid-cols-1/);
    assert.doesNotMatch(shared, /w-\[128px\]|sm:w-\[168px\]/);
    assert.match(shared, /pl-16/);
  });
});
