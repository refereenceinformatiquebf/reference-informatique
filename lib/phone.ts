/**
 * Indicatifs téléphoniques d'Afrique de l'Ouest et du Centre — source unique
 * pour PhoneInput (saisie) et countryFromPhone (déduction du pays côté serveur).
 * L'ordre est celui du sélecteur : Burkina Faso en tête (marché principal de
 * Référence Informatique), les pays visés par la publicité ensuite, « Autre »
 * toujours en dernier.
 */
export const AFRICAN_COUNTRIES = [
  "Burkina Faso",
  "Côte d'Ivoire",
  "Sénégal",
  "Cameroun",
  "Bénin",
  "Mali",
  "Togo",
  "Guinée",
  "Congo-Brazzaville",
  "Gabon",
  "RD Congo",
  "Mauritanie",
  "Niger",
  "Autre",
] as const;

export type AfricanCountry = (typeof AFRICAN_COUNTRIES)[number];

export const PHONE_DIAL_CODES: Partial<Record<AfricanCountry, string>> = {
  "Burkina Faso": "+226",
  "Côte d'Ivoire": "+225",
  Sénégal: "+221",
  Mali: "+223",
  Niger: "+227",
  Togo: "+228",
  Bénin: "+229",
  Cameroun: "+237",
  Guinée: "+224",
  Mauritanie: "+222",
  Gabon: "+241",
  "Congo-Brazzaville": "+242",
  "RD Congo": "+243",
};

/**
 * Longueur maximale d'un numéro local (sans indicatif) en Afrique francophone :
 * 10 chiffres (Côte d'Ivoire, Bénin, RD Congo écrit avec son 0 de tête), moins
 * ailleurs (8 au Burkina, Mali, Niger, Togo ; 9 au Sénégal, Cameroun, Guinée,
 * Congo-Brazzaville). Un numéro plus long qui commence par un indicatif connu
 * suivi d'un autre indicatif africain contient donc l'indicatif deux fois.
 */
const MAX_LOCAL_DIGITS = 10;
const CODE_LENGTH = 3;

const KNOWN_CODES: ReadonlySet<string> = new Set(
  Object.values(PHONE_DIAL_CODES).map((code) => code.slice(1)),
);

/** Indicatif connu (celui que le sélecteur ajoute) en tête de ces chiffres. */
function startsWithKnownCode(digits: string): boolean {
  return KNOWN_CODES.has(digits.slice(0, CODE_LENGTH));
}

/** Indicatif africain à trois chiffres (210 à 299) : ce qu'un client retape à tort. */
function startsWithAfricanCode(digits: string): boolean {
  return /^2[1-9]\d/.test(digits);
}

const RD_CONGO_CODE = "243";

/** Numéro de la RD Congo écrit avec son 0 de tête (« 243 081… ») : on le retire. */
function withoutRdCongoTrunkZero(digits: string): string {
  return digits.startsWith(`${RD_CONGO_CODE}0`)
    ? RD_CONGO_CODE + digits.slice(RD_CONGO_CODE.length + 1)
    : digits;
}

function dialDigits(country: string | null | undefined): string | null {
  const code = PHONE_DIAL_CODES[country as AfricanCountry];
  return code ? code.slice(1) : null;
}

/** Le numéro porte son indicatif : « + » ou « 00 » au début, ou un second « + » tapé par le client. */
function hasExplicitCode(raw: string): boolean {
  return /^\s*(\+|00)/.test(raw) || raw.lastIndexOf("+") > 0;
}

/**
 * Chiffres d'un numéro, indicatif compris, SANS indicatif répété. Le client qui
 * retape son indicatif dans le champ qui l'ajoute déjà donne « +226 +226 70… »,
 * « +226 226 70… » ou « +226 +225 07… » (indicatif d'un autre pays) : on garde
 * l'indicatif tapé en dernier, puis on retire l'indicatif répété.
 */
function dedupedDigits(raw: string): string {
  const lastPlus = raw.lastIndexOf("+");
  let digits = (lastPlus > 0 ? raw.slice(lastPlus) : raw).replace(/\D/g, "");
  if (hasExplicitCode(raw)) digits = digits.replace(/^00/, "");
  while (
    digits.length - CODE_LENGTH > MAX_LOCAL_DIGITS &&
    startsWithKnownCode(digits) &&
    startsWithAfricanCode(digits.slice(CODE_LENGTH))
  ) {
    digits = digits.slice(CODE_LENGTH);
  }
  return hasExplicitCode(raw) || digits.length > MAX_LOCAL_DIGITS
    ? withoutRdCongoTrunkZero(digits)
    : digits;
}

/**
 * Chiffres à mettre dans https://wa.me/… : indicatif pays compris, jamais
 * doublé. Un numéro local sans indicatif reçoit celui du pays du client s'il
 * est connu, sinon celui du Burkina Faso (8 chiffres). Null si inutilisable.
 */
export function whatsappDigits(
  raw: string | null | undefined,
  country?: string | null,
): string | null {
  if (!raw) return null;
  const digits = dedupedDigits(raw);
  if (digits.length < 8) return null;
  if (hasExplicitCode(raw) || digits.length > MAX_LOCAL_DIGITS) return digits;
  const code = dialDigits(country) ?? (digits.length === 8 ? "226" : null);
  if (code === RD_CONGO_CODE) {
    return `${code}${digits.replace(/^0/, "")}`;
  }
  return code ? `${code}${digits}` : digits;
}

/**
 * Numéro rangé au format « +226 70123456 » (indicatif, espace, numéro local en
 * chiffres), sans indicatif répété. Un numéro sans indicatif reconnaissable est
 * rendu tel que saisi.
 */
export function canonicalPhone(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const digits = dedupedDigits(trimmed);
  const explicit = hasExplicitCode(trimmed);
  if (!explicit && digits.length <= MAX_LOCAL_DIGITS) return trimmed;
  if (startsWithKnownCode(digits)) {
    return `+${digits.slice(0, CODE_LENGTH)} ${digits.slice(CODE_LENGTH)}`.trim();
  }
  return digits ? `+${digits}` : trimmed;
}

const NBSP = String.fromCharCode(160);

/** Numéro lisible : « +226 70 12 34 56 » (burkinabè, par paires) ; les autres tels que rangés. */
export function displayPhone(raw: string | null | undefined): string {
  if (!raw) return "";
  const canonical = canonicalPhone(raw);
  const match = /^\+226 (\d{2})(\d{2})(\d{2})(\d{2})$/.exec(canonical);
  return match
    ? `+226${NBSP}${match[1]}${NBSP}${match[2]}${NBSP}${match[3]}${NBSP}${match[4]}`
    : canonical;
}

/**
 * Saisie du champ « numéro » de PhoneInput : le client colle ou retape souvent
 * son numéro complet avec indicatif alors que le sélecteur l'ajoute déjà. On
 * reconnaît l'indicatif tapé, on bascule le sélecteur si c'est un autre pays, et
 * on ne garde dans le champ que le numéro local. Une saisie sans indicatif
 * reconnaissable est laissée telle quelle.
 */
export function parseTypedPhone(
  selected: AfricanCountry,
  typed: string,
): { country: AfricanCountry; local: string } {
  const explicit = hasExplicitCode(typed);
  const digits = dedupedDigits(typed);
  if (
    digits.length >= CODE_LENGTH &&
    (explicit || digits.length > MAX_LOCAL_DIGITS)
  ) {
    const country = AFRICAN_COUNTRIES.find(
      (candidate) => dialDigits(candidate) === digits.slice(0, CODE_LENGTH),
    );
    if (country) return { country, local: digits.slice(CODE_LENGTH) };
    // Indicatif d'un autre pays (+33…) : sélecteur « Autre », numéro complet.
    if (explicit && selected !== "Autre" && digits.length > CODE_LENGTH) {
      return { country: "Autre", local: `+${digits}` };
    }
  }
  return { country: selected, local: typed };
}

/** Déduit le pays depuis un numéro au format « +226 70000000 » (voir PhoneInput) — null si vide. */
export function countryFromPhone(phone: string): AfricanCountry | null {
  const trimmed = phone.trim();
  if (!trimmed) return null;
  for (const country of AFRICAN_COUNTRIES) {
    const code = PHONE_DIAL_CODES[country];
    if (code && trimmed.startsWith(code)) return country;
  }
  return "Autre";
}
