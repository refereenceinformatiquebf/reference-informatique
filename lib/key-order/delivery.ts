/**
 * Ce que le client indique pour recevoir sa clé, sans aucune dépendance (formulaire, serveur, e-mails,
 * administration) :
 *  - hors Ouagadougou, la GARE de la compagnie de transport où envoyer le colis ;
 *  - à Ouagadougou, en plus du quartier, sa POSITION sur la carte (facultative).
 *
 * Les deux s'écrivent dans l'adresse de livraison de la commande : aucune colonne en plus, et tout ce qui
 * affiche déjà l'adresse (administration, e-mails, exports) les montre.
 */

export const STATION_ANY = "Sans préférence";
export const STATION_OTHER = "Autre gare";

/** Compagnies proposées ; « Autre gare » ouvre un champ libre. */
export const BF_STATIONS = [
  "TSR",
  "STAF",
  "Rakieta",
  "Rahimo",
  "Saramaya",
  "SBTA",
  "TCV",
] as const;

export const STATION_CHOICES: readonly string[] = [
  STATION_ANY,
  ...BF_STATIONS,
  STATION_OTHER,
];

export const STATION_PREFIX = "Gare de préférence : ";

/** « Gare de préférence : TSR » ; sans choix (ou choix inconnu) : « sans préférence ». */
export function stationLine(
  choice: string | undefined,
  other: string | undefined,
): string {
  if (choice === STATION_OTHER && other?.trim()) {
    return `${STATION_PREFIX}${other.replace(/\s+/g, " ").trim()}`;
  }
  const known = (BF_STATIONS as readonly string[]).includes(choice ?? "");
  return `${STATION_PREFIX}${known ? choice : "sans préférence"}`;
}

export const POSITION_PREFIX = "Position GPS : ";

/** Le Burkina Faso tient dans ce rectangle : une position hors de lui ne sert pas à livrer. */
const BOUNDS = { south: 9.3, north: 15.2, west: -5.6, east: 2.5 };

/** « 12.371400,-1.519700 » : null si ce n'est pas une position au Burkina Faso. */
export function parsePosition(
  raw: string | null | undefined,
): { lat: number; lng: number } | null {
  const match = /^(-?\d{1,2}(?:\.\d{1,8})?),(-?\d{1,3}(?:\.\d{1,8})?)$/.exec(
    (raw ?? "").trim(),
  );
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return lat >= BOUNDS.south &&
    lat <= BOUNDS.north &&
    lng >= BOUNDS.west &&
    lng <= BOUNDS.east
    ? { lat, lng }
    : null;
}

/** Lien qui ouvre la position dans l'application de cartes du téléphone. */
export const mapUrl = (position: { lat: number; lng: number }) =>
  `https://www.google.com/maps?q=${position.lat.toFixed(6)},${position.lng.toFixed(6)}`;

/** L'adresse telle qu'on l'enregistre : le texte du client, puis sa position s'il l'a partagée. */
export function addressWithPosition(
  text: string,
  position: string | undefined,
): string {
  const found = parsePosition(position);
  return found ? `${text}\n${POSITION_PREFIX}${mapUrl(found)}` : text;
}

/** Relit une adresse enregistrée : le texte d'un côté, le lien de la carte de l'autre. */
export function splitAddress(address: string | null | undefined): {
  text: string;
  map: string | null;
} {
  const lines = (address ?? "").split("\n");
  // Seul un lien que le site a écrit lui-même devient cliquable, jamais un lien tapé par un client.
  const written = new RegExp(
    `^${POSITION_PREFIX}(https://www\\.google\\.com/maps\\?q=-?\\d+\\.\\d{6},-?\\d+\\.\\d{6})$`,
  );
  const last = written.exec(lines[lines.length - 1] ?? "");
  return last
    ? { text: lines.slice(0, -1).join("\n"), map: last[1] }
    : { text: address ?? "", map: null };
}
