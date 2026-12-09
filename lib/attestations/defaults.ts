import { MAX_TOPICS } from "./model";

type CatalogLike = {
  slug: string;
  name: string;
  kind: string;
  contents?: { title: string }[];
};

export type AttestationProductOption = {
  slug: string;
  /** Intitulé proposé sur l'attestation (le nom du produit, modifiable). */
  formation: string;
  /** Rubriques proposées (les thèmes de la fiche produit, 8 au maximum). */
  topics: string[];
  isFormation: boolean;
};

/**
 * Valeurs proposées quand on choisit un produit du catalogue : l'intitulé et les
 * thèmes de la fiche (Word, Excel, PowerPoint, intelligence artificielle…). Tout reste
 * modifiable avant de délivrer.
 */
export function attestationOptions(
  products: CatalogLike[],
): AttestationProductOption[] {
  return products
    .map((product) => ({
      slug: product.slug,
      formation: product.name,
      topics: (product.contents ?? [])
        .map((group) => group.title.trim())
        .filter(Boolean)
        .slice(0, MAX_TOPICS),
      isFormation: product.kind === "formation",
    }))
    .sort(
      (a, b) =>
        Number(b.isFormation) - Number(a.isFormation) ||
        a.formation.localeCompare(b.formation, "fr"),
    );
}
