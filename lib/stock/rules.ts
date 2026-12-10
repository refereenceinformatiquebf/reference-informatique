/**
 * Stock « Licences et codes » de l'assistant : règles PURES (aucune base, aucun réseau), testables à
 * elles seules. Voir PROMPTS-ASSISTANT-PRO.md, décisions D18 à D22.
 *
 * Trois types de valeurs, tels qu'ils figurent sur les lots PDF d'Expert du Numérique :
 *  - code d'activation à 4 chiffres : le client le saisit sur expertdunumerique.com/activation et
 *    reçoit sa licence ;
 *  - licence en ligne  EXPERT-DU-NUMERIQUE-XXXXX-XXXXX  (connexion internet requise) ;
 *  - licence hors ligne  EXPERT-XXXXX-XXXXX-XXXXX  (un appareil).
 */

export type StockKind = "CODE_4" | "LICENCE_EN_LIGNE" | "LICENCE_HORS_LIGNE";
export type StockStatus = "DISPONIBLE" | "ENVOYE" | "RETIRE";

export const STOCK_KINDS: readonly StockKind[] = [
  "CODE_4",
  "LICENCE_EN_LIGNE",
  "LICENCE_HORS_LIGNE",
];

export const KIND_LABELS: Record<
  StockKind,
  { label: string; short: string; hint: string }
> = {
  CODE_4: {
    label: "Code d'activation (4 chiffres)",
    short: "Code 4 chiffres",
    hint: "Le client le saisit sur le site d'activation et reçoit sa licence.",
  },
  LICENCE_EN_LIGNE: {
    label: "Licence en ligne",
    short: "Licence en ligne",
    hint: "À saisir dans l'application d'activation — connexion internet requise.",
  },
  LICENCE_HORS_LIGNE: {
    label: "Licence hors ligne",
    short: "Licence hors ligne",
    hint: "Valable pour un appareil, sans connexion internet.",
  },
};

export const STATUS_LABELS: Record<StockStatus, string> = {
  DISPONIBLE: "Disponible",
  ENVOYE: "Envoyée",
  RETIRE: "Retirée",
};

/** Site où le client saisit son code à 4 chiffres. */
export const ACTIVATION_SITE = "expertdunumerique.com/activation";

/** Seuil d'alerte : à 10 valeurs disponibles ou moins pour un type, on prévient (D22). */
export const LOW_STOCK_THRESHOLD = 10;

const PATTERNS: Record<StockKind, RegExp> = {
  CODE_4: /^\d{4}$/,
  LICENCE_EN_LIGNE: /^EXPERT-DU-NUMERIQUE-[A-Z0-9]{5}-[A-Z0-9]{5}$/,
  LICENCE_HORS_LIGNE: /^EXPERT-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}$/,
};

/** Valeur rangée : sans espaces ni tirets exotiques, en majuscules. */
export function normalizeValue(raw: string): string {
  return raw
    .replace(/[‐-―−]/g, "-")
    .replace(/[\s ​]+/g, "")
    .toUpperCase();
}

/** Le type d'une valeur déjà normalisée, ou null si elle ne ressemble à aucun format connu. */
export function detectKind(value: string): StockKind | null {
  return STOCK_KINDS.find((kind) => PATTERNS[kind].test(value)) ?? null;
}

export function isValidFor(kind: StockKind, value: string): boolean {
  return PATTERNS[kind].test(value);
}

/**
 * Valeur masquée pour les listes et les historiques : on garde juste de quoi la reconnaître, jamais
 * de quoi l'utiliser (décision D19).
 */
export function maskValue(kind: StockKind, value: string): string {
  if (kind === "CODE_4") return `••${value.slice(2)}`;
  return `••••-${value.slice(-4)}`;
}

/* ------------------------------------------------------------------ import */

export type ImportReport = {
  /** Valeurs reconnues, sans doublon, prêtes à être ajoutées. */
  items: { kind: StockKind; value: string }[];
  /** Valeurs présentes plusieurs fois dans le texte collé (une seule est gardée). */
  duplicates: string[];
  /** Éléments qui ne sont pas des valeurs valides. */
  invalid: { raw: string; reason: string }[];
};

/**
 * Lit un texte collé : une valeur par ligne (virgules, points-virgules et espaces séparent aussi).
 * Si `expected` est donné, toute valeur d'un autre type est refusée (on évite de mélanger les types
 * par erreur) ; sinon le type est reconnu à la forme. Les doublons du texte sont comptés une fois.
 */
export function parseImportText(
  text: string,
  expected?: StockKind,
): ImportReport {
  const report: ImportReport = { items: [], duplicates: [], invalid: [] };
  const seen = new Set<string>();
  for (const raw of text
    .split(/[\n\r,;]+/)
    .flatMap((line) => line.trim().split(/\s+/))) {
    if (!raw) continue;
    const value = normalizeValue(raw);
    if (!value) continue;
    const kind = detectKind(value);
    if (!kind) {
      report.invalid.push({
        raw: raw.slice(0, 40),
        reason: "Format non reconnu.",
      });
      continue;
    }
    if (expected && kind !== expected) {
      report.invalid.push({
        raw: raw.slice(0, 40),
        reason: `Ce n'est pas : ${KIND_LABELS[expected].label.toLowerCase()}.`,
      });
      continue;
    }
    const key = `${kind}:${value}`;
    if (seen.has(key)) {
      report.duplicates.push(value);
      continue;
    }
    seen.add(key);
    report.items.push({ kind, value });
  }
  return report;
}

/**
 * Valeurs d'un type trouvées dans le TEXTE d'un PDF de lot (extrait page par page) : on ne garde que
 * les éléments qui ont exactement la forme attendue. Les numéros de ticket (#0001), les libellés et
 * les dates n'en ont pas la forme. Sans doublon, dans l'ordre d'apparition.
 */
export function extractValues(text: string, kind: StockKind): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const token of text
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .split(/[\s\u00a0]+/)) {
    const value = token.toUpperCase();
    if (!PATTERNS[kind].test(value) || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

/* ------------------------------------------------------------------ messages */

/**
 * Message WhatsApp à envoyer au client avec sa valeur. Les mots reprennent ceux des lots PDF (site
 * d'activation, « connexion requise », « 1 appareil ») : aucune promesse de plus (décision D21).
 */
export function clientMessage(
  kind: StockKind,
  value: string,
  client: { firstName?: string | null },
): string {
  const hello = client.firstName?.trim()
    ? `Bonjour ${client.firstName.trim()},`
    : "Bonjour,";
  switch (kind) {
    case "CODE_4":
      return [
        hello,
        "",
        `Voici votre code d'activation Windows & Office : *${value}*`,
        "",
        `1. Rendez-vous sur ${ACTIVATION_SITE}`,
        "2. Saisissez ce code pour récupérer votre licence.",
        "",
        "Ce code est personnel : ne le partagez pas.",
      ].join("\n");
    case "LICENCE_EN_LIGNE":
      return [
        hello,
        "",
        "Voici votre licence en ligne Windows & Office :",
        `*${value}*`,
        "",
        "À saisir dans l'application d'activation. Une connexion internet est nécessaire.",
        "",
        "Cette licence est personnelle : ne la partagez pas.",
      ].join("\n");
    case "LICENCE_HORS_LIGNE":
      return [
        hello,
        "",
        "Voici votre licence hors ligne Windows & Office :",
        `*${value}*`,
        "",
        "Elle est valable pour un appareil et s'utilise sans connexion internet.",
        "",
        "Cette licence est personnelle : ne la partagez pas.",
      ].join("\n");
  }
}

/* ------------------------------------------------------------------ chiffres */

export type StockCounts = Record<
  StockKind,
  {
    available: number;
    sent: number;
    withdrawn: number;
    total: number;
    low: boolean;
    empty: boolean;
  }
>;

/** Décompte par type et par statut, avec l'état d'alerte (bas, vide). */
export function summarizeStock(
  items: readonly { kind: StockKind; status: StockStatus }[],
): StockCounts {
  const counts = {} as StockCounts;
  for (const kind of STOCK_KINDS) {
    const mine = items.filter((item) => item.kind === kind);
    const available = mine.filter(
      (item) => item.status === "DISPONIBLE",
    ).length;
    counts[kind] = {
      available,
      sent: mine.filter((item) => item.status === "ENVOYE").length,
      withdrawn: mine.filter((item) => item.status === "RETIRE").length,
      total: mine.length,
      low: available <= LOW_STOCK_THRESHOLD,
      empty: available === 0,
    };
  }
  return counts;
}

/** Types dont le stock est bas ou vide (pour l'alerte). Un type jamais approvisionné n'alerte pas. */
export function lowStockKinds(
  counts: StockCounts,
): { kind: StockKind; available: number; empty: boolean }[] {
  return STOCK_KINDS.filter(
    (kind) => counts[kind].total > 0 && counts[kind].low,
  ).map((kind) => ({
    kind,
    available: counts[kind].available,
    empty: counts[kind].empty,
  }));
}

/* ------------------------------------------------------------------ saisies */

/** Nettoie un motif libre (remise en stock, retrait). */
export function cleanReason(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, 300);
}

export const REASON_MIN_LENGTH = 5;

export function isGoodReason(raw: string): boolean {
  return cleanReason(raw).length >= REASON_MIN_LENGTH;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isStockId = (value: string) => UUID.test(value);

export function isStockKind(value: string): value is StockKind {
  return (STOCK_KINDS as readonly string[]).includes(value);
}
