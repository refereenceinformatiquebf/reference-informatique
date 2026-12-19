/** Villes proposées par le formulaire de la clé ; « Autre ville » ouvre un champ libre (la livraison couvre tout le Burkina Faso). */
export const OTHER_CITY = "Autre ville";

export const BF_CITIES = [
  "Ouagadougou",
  "Bobo-Dioulasso",
  "Koudougou",
  "Ouahigouya",
  "Banfora",
  "Dédougou",
  "Kaya",
  "Tenkodogo",
  "Fada N'Gourma",
  "Dori",
  "Gaoua",
  "Ziniaré",
  OTHER_CITY,
] as const;

/**
 * Ouagadougou est la seule ville où l'on LIVRE (et où l'on peut payer à la livraison) ; partout ailleurs
 * on EXPÉDIE, après un paiement en ligne. « ouaga », « Ouagadougou » ou « OUAGADOUGOU » sont la même ville,
 * même tapés dans le champ « autre ville ».
 */
export function isOuagadougou(city: string | null | undefined): boolean {
  const plain = (city ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
  return plain === "ouagadougou" || plain === "ouaga";
}
