import { countryFromPhone } from "@/lib/phone";

/**
 * Calculs d'affichage du tableau de bord : tendances et parts en pourcentage.
 * Fonctions pures — aucune donnée inventée : sans période de comparaison
 * exploitable, on ne montre pas de tendance.
 */

export type Trend = { text: string; direction: "up" | "down" | "flat" };

/**
 * Évolution entre deux périodes de même durée.
 * - rien sur les deux périodes : pas de tendance (null) ;
 * - rien avant, quelque chose maintenant : « Premières ventes » (pas de division par zéro) ;
 * - sinon un pourcentage arrondi, « stable » sous 1 %.
 */
export function trendOf(
  current: number,
  previous: number,
  comparedTo: string,
): Trend | null {
  if (current === 0 && previous === 0) return null;
  if (previous === 0) return { text: "Premières ventes", direction: "up" };
  const percent = Math.round(((current - previous) / previous) * 100);
  if (percent === 0) return { text: `stable ${comparedTo}`, direction: "flat" };
  const sign = percent > 0 ? "+" : "−";
  return {
    text: `${sign}${Math.abs(percent)} % ${comparedTo}`,
    direction: percent > 0 ? "up" : "down",
  };
}

/**
 * Parts en pourcentage entières dont la somme fait toujours 100 (méthode du
 * plus fort reste) : « 34 % + 33 % + 33 % » plutôt que « 33 + 33 + 33 = 99 ».
 * Total nul : toutes les parts valent 0.
 */
export function sharesOf(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + Math.max(0, value), 0);
  if (total === 0) return values.map(() => 0);
  const exact = values.map((value) => (Math.max(0, value) / total) * 100);
  const floors = exact.map(Math.floor);
  let remaining = 100 - floors.reduce((sum, value) => sum + value, 0);
  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of byRemainder) {
    if (remaining <= 0) break;
    floors[index]! += 1;
    remaining -= 1;
  }
  return floors;
}

/** Largeur d'une barre (0-100) par rapport à la plus grande valeur de la liste. */
export function barWidths(values: number[]): number[] {
  const max = Math.max(...values, 0);
  if (max === 0) return values.map(() => 0);
  return values.map((value) => Math.max(4, Math.round((value / max) * 100)));
}

/**
 * Pays des clients ayant payé : le pays du profil, sinon celui que donne
 * l'indicatif du numéro (« +226… »). Un numéro sans indicatif ou un pays
 * absent comptent comme « Non précisé » — on ne devine jamais.
 */
export function tallyCountries(
  rows: { country: string | null; phone: string | null }[],
  limit = 6,
): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const phone = row.phone?.trim() ?? "";
    const name =
      row.country?.trim() ||
      (phone.startsWith("+") ? countryFromPhone(phone) : null) ||
      "Non précisé";
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fr"))
    .slice(0, limit);
}
