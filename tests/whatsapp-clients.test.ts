/**
 * Base « Clients WhatsApp » : règles pures (saisie, droits, e-mail, reçu, chiffres, export).
 * Aucune base, aucun envoi. Lancer : npm test
 */
import "./setup";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_EMAIL_SENDS,
  MIN_EMAIL_INTERVAL_MS,
  canAccessClient,
  canDeleteClient,
  canSendEmail,
  cleanNote,
  cleanText,
  clientRef,
  clientSchema,
  clientsToCsv,
  contactMessage,
  csvPhone,
  emailStatus,
  eventLabel,
  findDuplicates,
  fullName,
  isCalendarDay,
  isClientId,
  matchesQuery,
  parseAmount,
  readClientForm,
  receiptEligibility,
  receiptLockedChanges,
  suggestServices,
  summarizeClients,
  todayIso,
  type ClientView,
} from "../lib/whatsapp-clients/rules";

const NOW = new Date("2026-12-10T12:00:00Z");

const valid = {
  firstName: "Awa",
  lastName: "Ouédraogo",
  phone: "+226 70123456",
  email: "awa@exemple.com",
  serviceName: "Activation de Windows 11",
  amountPaid: "4000",
  servedOn: "2026-12-10",
  notes: "",
};

const parse = (over: Partial<typeof valid> = {}) =>
  clientSchema(NOW).safeParse({ ...valid, ...over });

const errorsOf = (over: Partial<typeof valid>) => {
  const result = parse(over);
  assert.equal(result.success, false);
  return result.success ? {} : result.error.flatten().fieldErrors;
};

function view(over: Partial<ClientView> = {}): ClientView {
  return {
    id: "3f9a1c7b-1111-4222-8333-444455556666",
    firstName: "Awa",
    lastName: "Ouédraogo",
    phone: "+226 70123456",
    email: "awa@exemple.com",
    serviceName: "Activation de Windows 11",
    amountPaid: 4000,
    servedOn: new Date("2026-12-10T00:00:00Z"),
    notes: null,
    createdById: "aaaaaaaa-0000-4000-8000-000000000001",
    createdByLabel: "assistant@exemple.com",
    emailSentAt: null,
    emailSendCount: 0,
    receiptNumber: null,
    receiptIssuedAt: null,
    receiptEmailedAt: null,
    receiptEmailCount: 0,
    archivedAt: null,
    archiveReason: null,
    createdAt: new Date("2026-12-10T09:00:00Z"),
    ...over,
  };
}

describe("saisie d'une fiche", () => {
  it("accepte une fiche complète", () => {
    const result = parse();
    assert.equal(result.success, true);
    if (!result.success) return;
    assert.equal(result.data.firstName, "Awa");
    assert.equal(result.data.phone, "+226 70123456");
    assert.equal(result.data.amountPaid, 4000);
    assert.equal(result.data.notes, null);
  });

  it("nettoie les espaces et conserve les accents", () => {
    const result = parse({
      firstName: "  Jean   Marc ",
      lastName: "N'Tcha  de la Croix",
    });
    assert.equal(result.success, true);
    if (!result.success) return;
    assert.equal(result.data.firstName, "Jean Marc");
    assert.equal(result.data.lastName, "N'Tcha de la Croix");
  });

  it("refuse un prénom ou un nom vide ou trop long", () => {
    assert.ok(errorsOf({ firstName: "  " }).firstName);
    assert.ok(errorsOf({ lastName: "x" }).lastName);
    assert.ok(errorsOf({ firstName: "a".repeat(61) }).firstName);
  });

  it("range le téléphone au format canonique et ne double jamais l'indicatif", () => {
    const doubled = parse({ phone: "+226 +226 70123456" });
    assert.equal(doubled.success, true);
    if (doubled.success) assert.equal(doubled.data.phone, "+226 70123456");
    const ci = parse({ phone: "+225 0712345678" });
    assert.equal(ci.success, true);
    if (ci.success) assert.equal(ci.data.phone, "+225 0712345678");
  });

  it("refuse un numéro sans indicatif, trop court ou trop long", () => {
    assert.ok(errorsOf({ phone: "70123456" }).phone);
    assert.ok(errorsOf({ phone: "+226 7012" }).phone);
    assert.ok(errorsOf({ phone: "+226 " + "1".repeat(20) }).phone);
    assert.ok(errorsOf({ phone: "" }).phone);
  });

  it("l'e-mail est facultatif, mis en minuscules, et vérifié", () => {
    const none = parse({ email: "  " });
    assert.equal(none.success, true);
    if (none.success) assert.equal(none.data.email, null);
    const upper = parse({ email: " Awa@Exemple.COM " });
    assert.equal(upper.success, true);
    if (upper.success) assert.equal(upper.data.email, "awa@exemple.com");
    assert.ok(errorsOf({ email: "pas-un-mail" }).email);
    assert.ok(errorsOf({ email: "a@" }).email);
  });

  it("exige un service de 3 à 120 caractères", () => {
    assert.ok(errorsOf({ serviceName: "" }).serviceName);
    assert.ok(errorsOf({ serviceName: "ab" }).serviceName);
    assert.ok(errorsOf({ serviceName: "x".repeat(121) }).serviceName);
  });

  it("comprend les montants écrits à la main", () => {
    assert.equal(parseAmount("4 000"), 4000);
    assert.equal(parseAmount("4000 FCFA"), 4000);
    assert.equal(parseAmount("4.000"), 4000);
    assert.equal(parseAmount("4 000 F"), 4000);
    assert.equal(parseAmount(""), null);
    assert.equal(parseAmount("   "), null);
    assert.ok(Number.isNaN(parseAmount("abc")));
    assert.ok(Number.isNaN(parseAmount("-5")));
  });

  it("le montant est facultatif mais borné", () => {
    const none = parse({ amountPaid: "" });
    assert.equal(none.success, true);
    if (none.success) assert.equal(none.data.amountPaid, null);
    assert.ok(errorsOf({ amountPaid: "abc" }).amountPaid);
    assert.ok(errorsOf({ amountPaid: "0" }).amountPaid);
    assert.ok(errorsOf({ amountPaid: "-100" }).amountPaid);
    assert.ok(errorsOf({ amountPaid: "10000001" }).amountPaid);
    assert.equal(parse({ amountPaid: "10000000" }).success, true);
  });

  it("la date doit exister et ne pas être dans le futur", () => {
    assert.ok(errorsOf({ servedOn: "2026-02-31" }).servedOn);
    assert.ok(errorsOf({ servedOn: "10/12/2026" }).servedOn);
    assert.ok(errorsOf({ servedOn: "" }).servedOn);
    assert.ok(errorsOf({ servedOn: "2026-12-12" }).servedOn);
    // Aujourd'hui et demain (décalage de fuseau) passent.
    assert.equal(parse({ servedOn: "2026-12-10" }).success, true);
    assert.equal(parse({ servedOn: "2026-12-11" }).success, true);
    assert.equal(parse({ servedOn: "2024-02-29" }).success, true);
    assert.equal(isCalendarDay("2025-02-29"), false);
  });

  it("la note est facultative, nettoyée et limitée à 1000 caractères", () => {
    const some = parse({ notes: "Guidée\u0000 en 10 min.\n\n\n\nOK" });
    assert.equal(some.success, true);
    if (some.success) assert.equal(some.data.notes, "Guidée en 10 min.\n\nOK");
    assert.ok(errorsOf({ notes: "x".repeat(1001) }).notes);
  });

  it("nettoyage de texte", () => {
    assert.equal(cleanText("  a \t b\n c "), "a b c");
    assert.equal(cleanNote("a\r\nb"), "a\nb");
  });

  it("lit un formulaire : champ absent = chaîne vide", () => {
    const form = new FormData();
    form.set("firstName", "Awa");
    const read = readClientForm(form);
    assert.equal(read.firstName, "Awa");
    assert.equal(read.email, "");
    assert.equal(read.amountPaid, "");
  });

  it("todayIso donne le jour UTC", () => {
    assert.equal(todayIso(NOW), "2026-12-10");
  });
});

describe("droits d'accès", () => {
  const mine = { createdById: "aaaaaaaa-0000-4000-8000-000000000001" };
  const theirs = { createdById: "bbbbbbbb-0000-4000-8000-000000000002" };
  const assistantA = {
    id: "aaaaaaaa-0000-4000-8000-000000000001",
    role: "ASSISTANT" as const,
  };

  it("l'administrateur voit toutes les fiches", () => {
    const admin = {
      id: "cccccccc-0000-4000-8000-000000000003",
      role: "ADMIN" as const,
    };
    assert.equal(canAccessClient(admin, mine), true);
    assert.equal(canAccessClient(admin, theirs), true);
    assert.equal(canAccessClient(admin, { createdById: null }), true);
  });

  it("l'assistant ne voit que SES fiches", () => {
    assert.equal(canAccessClient(assistantA, mine), true);
    assert.equal(canAccessClient(assistantA, theirs), false);
    assert.equal(canAccessClient(assistantA, { createdById: null }), false);
  });

  it("un client n'a aucun droit", () => {
    const client = {
      id: "aaaaaaaa-0000-4000-8000-000000000001",
      role: "CLIENT" as const,
    };
    assert.equal(canAccessClient(client, mine), false);
  });

  it("seul l'administrateur supprime", () => {
    assert.equal(canDeleteClient({ id: "x", role: "ADMIN" }), true);
    assert.equal(canDeleteClient(assistantA), false);
    assert.equal(canDeleteClient({ id: "x", role: "CLIENT" }), false);
  });

  it("reconnaît un identifiant de fiche", () => {
    assert.equal(isClientId("3f9a1c7b-1111-4222-8333-444455556666"), true);
    assert.equal(isClientId("../etc/passwd"), false);
    assert.equal(isClientId(""), false);
    assert.equal(isClientId("3f9a1c7b-1111-4222-8333-44445555666"), false);
  });
});

describe("doublons et suggestions", () => {
  it("compare les chiffres du téléphone", () => {
    const rows = [{ phone: "+226 70123456" }, { phone: "+225 0712345678" }];
    assert.equal(findDuplicates(rows, "+226 70123456").length, 1);
    assert.equal(findDuplicates(rows, "+22670123456").length, 1);
    assert.equal(findDuplicates(rows, "+226 70000000").length, 0);
  });

  it("propose d'abord les services déjà saisis, sans doublon de casse", () => {
    const list = suggestServices([
      "Activation de Windows 11",
      "activation de windows 11",
      "Réparation écran",
      "Réparation écran",
      "Réparation écran",
    ]);
    assert.equal(list[0], "Réparation écran");
    assert.equal(list[1], "Activation de Windows 11");
    assert.equal(
      list.filter((s) => s.toLowerCase() === "activation de windows 11").length,
      1,
    );
    assert.ok(list.includes("Installation de Windows"));
  });
});

describe("e-mail de confirmation : garde-fous", () => {
  const base = {
    enabled: true,
    email: "awa@exemple.com",
    archived: false,
    sendCount: 0,
    lastSentAt: null,
  };

  it("autorise un premier envoi", () => {
    assert.deepEqual(canSendEmail(base, NOW), { ok: true });
  });

  it("refuse si l'interrupteur du propriétaire est éteint", () => {
    assert.deepEqual(canSendEmail({ ...base, enabled: false }, NOW), {
      ok: false,
      reason: "disabled",
    });
  });

  it("refuse sans e-mail ou avec une adresse invalide", () => {
    assert.deepEqual(canSendEmail({ ...base, email: null }, NOW), {
      ok: false,
      reason: "no_email",
    });
    assert.deepEqual(canSendEmail({ ...base, email: "pas-un-mail" }, NOW), {
      ok: false,
      reason: "no_email",
    });
  });

  it("refuse sur une fiche archivée", () => {
    assert.deepEqual(canSendEmail({ ...base, archived: true }, NOW), {
      ok: false,
      reason: "archived",
    });
  });

  it(`refuse au-delà de ${MAX_EMAIL_SENDS} envois`, () => {
    assert.deepEqual(
      canSendEmail(
        {
          ...base,
          sendCount: MAX_EMAIL_SENDS - 1,
          lastSentAt: new Date(NOW.getTime() - 3_600_000),
        },
        NOW,
      ),
      { ok: true },
    );
    assert.deepEqual(
      canSendEmail(
        {
          ...base,
          sendCount: MAX_EMAIL_SENDS,
          lastSentAt: new Date(NOW.getTime() - 3_600_000),
        },
        NOW,
      ),
      { ok: false, reason: "limit" },
    );
  });

  it("espace deux envois d'au moins une minute (bornes exactes)", () => {
    const sent = (msAgo: number) => ({
      ...base,
      sendCount: 1,
      lastSentAt: new Date(NOW.getTime() - msAgo),
    });
    assert.deepEqual(canSendEmail(sent(MIN_EMAIL_INTERVAL_MS - 1), NOW), {
      ok: false,
      reason: "too_soon",
    });
    assert.deepEqual(canSendEmail(sent(MIN_EMAIL_INTERVAL_MS), NOW), {
      ok: true,
    });
  });

  it("l'interrupteur éteint l'emporte sur tout le reste", () => {
    assert.deepEqual(
      canSendEmail(
        { ...base, enabled: false, email: null, archived: true, sendCount: 9 },
        NOW,
      ),
      { ok: false, reason: "disabled" },
    );
  });

  it("statut d'envoi affiché", () => {
    assert.equal(emailStatus({ email: null, emailSentAt: null }), "none");
    assert.equal(
      emailStatus({ email: "a@b.co", emailSentAt: null }),
      "pending",
    );
    assert.equal(emailStatus({ email: "a@b.co", emailSentAt: NOW }), "sent");
  });
});

describe("reçu", () => {
  it("exige un montant supérieur à zéro", () => {
    assert.deepEqual(
      receiptEligibility({ amountPaid: 4000, archivedAt: null }),
      { ok: true },
    );
    assert.deepEqual(
      receiptEligibility({ amountPaid: null, archivedAt: null }),
      { ok: false, reason: "no_amount" },
    );
    assert.deepEqual(receiptEligibility({ amountPaid: 0, archivedAt: null }), {
      ok: false,
      reason: "no_amount",
    });
  });

  it("refuse sur une fiche archivée", () => {
    assert.deepEqual(
      receiptEligibility({ amountPaid: 4000, archivedAt: NOW }),
      { ok: false, reason: "archived" },
    );
  });
});

describe("verrou du reçu et recherche", () => {
  const issued = {
    receiptNumber: "REC-2026-000001",
    amountPaid: 4000,
    servedOn: new Date("2026-12-10T00:00:00Z"),
    serviceName: "Windows",
  };
  const same = {
    amountPaid: 4000,
    servedOn: "2026-12-10",
    serviceName: "Windows",
  };

  it("sans reçu, rien n'est verrouillé", () => {
    assert.deepEqual(
      receiptLockedChanges(
        { ...issued, receiptNumber: null },
        { amountPaid: 1, servedOn: "2020-01-01", serviceName: "Autre" },
      ),
      [],
    );
  });

  it("après le reçu, montant, date et service sont verrouillés", () => {
    assert.deepEqual(receiptLockedChanges(issued, same), []);
    assert.deepEqual(
      receiptLockedChanges(issued, { ...same, amountPaid: 5000 }),
      ["le montant"],
    );
    assert.deepEqual(
      receiptLockedChanges(issued, { ...same, amountPaid: null }),
      ["le montant"],
    );
    assert.deepEqual(
      receiptLockedChanges(issued, { ...same, servedOn: "2026-12-09" }),
      ["la date"],
    );
    assert.deepEqual(
      receiptLockedChanges(issued, {
        amountPaid: 1,
        servedOn: "2020-01-01",
        serviceName: "X",
      }),
      ["le montant", "la date", "le service"],
    );
  });

  it("la recherche trouve par nom, e-mail, service et chiffres du téléphone", () => {
    const c = view();
    assert.equal(matchesQuery(c, ""), true);
    assert.equal(matchesQuery(c, "ouédraogo"), true);
    assert.equal(matchesQuery(c, "AWA OUÉDRAOGO"), true);
    assert.equal(matchesQuery(c, "exemple.com"), true);
    assert.equal(matchesQuery(c, "windows 11"), true);
    assert.equal(matchesQuery(c, "22670123456"), true);
    assert.equal(matchesQuery(c, "70 12 34 56"), true);
    assert.equal(matchesQuery(c, "+226 70123456"), true);
    assert.equal(matchesQuery(c, "traoré"), false);
    assert.equal(matchesQuery(c, "99"), false);
  });
});

describe("message de contact", () => {
  it("nomme le client et le service, sans prix ni lien", () => {
    const text = contactMessage({
      firstName: "Awa",
      serviceName: "Activation de Windows 11",
    });
    assert.match(text, /Bonjour Awa,/);
    assert.match(text, /Activation de Windows 11/);
    assert.doesNotMatch(text, /https?:\/\//);
    assert.doesNotMatch(text, /FCFA|F CFA/i);
  });
});

describe("chiffres", () => {
  const rows = [
    view({
      serviceName: "Windows",
      amountPaid: 4000,
      emailSendCount: 2,
      receiptNumber: "REC-2026-000001",
    }),
    view({
      serviceName: "Windows",
      amountPaid: 3000,
      email: null,
      createdAt: new Date("2026-12-05T09:00:00Z"),
    }),
    view({
      serviceName: "Office",
      amountPaid: null,
      createdAt: new Date("2026-11-20T09:00:00Z"),
    }),
    view({
      serviceName: "Windows",
      amountPaid: 9999,
      archivedAt: NOW,
      createdAt: new Date("2026-12-10T10:00:00Z"),
    }),
  ];
  const sum = summarizeClients(rows, NOW);

  it("sépare les fiches actives des archivées", () => {
    assert.equal(sum.total, 4);
    assert.equal(sum.active, 3);
    assert.equal(sum.archived, 1);
  });

  it("n'additionne pas les montants des fiches archivées", () => {
    assert.equal(sum.declaredAmount, 7000);
  });

  it("compte par période d'enregistrement (archivées exclues)", () => {
    assert.equal(sum.today, 1);
    assert.equal(sum.last7Days, 2);
    assert.equal(sum.last30Days, 3);
  });

  it("compte e-mails, reçus et fiches avec e-mail", () => {
    assert.equal(sum.withEmail, 2);
    assert.equal(sum.emailsSent, 2);
    assert.equal(sum.receipts, 1);
  });

  it("classe les services par fréquence", () => {
    assert.deepEqual(sum.byService, [
      { service: "Windows", count: 2 },
      { service: "Office", count: 1 },
    ]);
  });

  it("liste vide : tout à zéro", () => {
    const empty = summarizeClients([], NOW);
    assert.equal(empty.total, 0);
    assert.equal(empty.declaredAmount, 0);
    assert.deepEqual(empty.byService, []);
  });
});

describe("export CSV pour Excel", () => {
  it("commence par le BOM, sépare par « ; » et termine les lignes par CRLF", () => {
    const csv = clientsToCsv([view()]);
    assert.equal(csv.charCodeAt(0), 0xfeff);
    const lines = csv.slice(1).split("\r\n");
    assert.equal(lines.length, 3); // en-tête, 1 fiche, fin de fichier vide
    assert.equal(lines[0].split(";")[1], "Prénom");
    assert.equal(lines[2], "");
  });

  it("garde les accents et écrit le téléphone lisible", () => {
    const csv = clientsToCsv([view()]);
    assert.match(csv, /Ouédraogo/);
    assert.match(csv, /\(\+226\) 70123456/);
    assert.doesNotMatch(csv, /;\+226/);
  });

  it("neutralise les formules et protège les points-virgules et guillemets", () => {
    const csv = clientsToCsv([
      view({
        notes: "=SOMME(A1:A2)",
        serviceName: 'Windows; "pro"',
        lastName: "+cmd",
      }),
    ]);
    assert.match(csv, /'=SOMME\(A1:A2\)/);
    assert.match(csv, /"Windows; ""pro"""/);
    assert.match(csv, /'\+cmd/);
  });

  it("indique l'état d'archivage et le reçu", () => {
    const csv = clientsToCsv([
      view({ archivedAt: NOW, receiptNumber: "REC-2026-000007" }),
    ]);
    assert.match(csv, /REC-2026-000007/);
    assert.match(csv, /;Oui;/);
  });

  it("csvPhone ne touche pas un numéro déjà lisible", () => {
    assert.equal(csvPhone("(+226) 70123456"), "(+226) 70123456");
    assert.equal(csvPhone("70123456"), "70123456");
  });
});

describe("petits utilitaires", () => {
  it("nom complet, référence et libellés d'événements", () => {
    assert.equal(
      fullName({ firstName: "Awa", lastName: "Ouédraogo" }),
      "Awa Ouédraogo",
    );
    assert.equal(clientRef("3f9a1c7b-1111-4222-8333-444455556666"), "3F9A1C7B");
    assert.equal(eventLabel("CREE"), "Fiche enregistrée");
    assert.equal(eventLabel("INCONNU"), "INCONNU");
  });
});
