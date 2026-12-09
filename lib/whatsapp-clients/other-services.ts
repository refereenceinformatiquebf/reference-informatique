/**
 * « Nos autres services » : le bloc présenté dans les e-mails aux clients WhatsApp (décision D8).
 * Construit depuis le CATALOGUE RÉEL du site (familles de services et types de produits) : aucun
 * texte, aucun prix ni aucune promesse inventés. Pur : aucune base, aucun réseau.
 */
import { ALL_SERVICE_FAMILIES, PRODUCT_KINDS } from "@/lib/catalog";
import { PUBLIC_BASE_URL } from "@/lib/public-url";

export type OtherServiceItem = {
  title: string;
  text: string;
  href: string;
};

/** Espaces insécables du catalogue → espaces ordinaires (plus sûrs dans un e-mail). */
const plain = (text: string) => text.replace(/[  ]/g, " ");

/**
 * Les services de l'entreprise (conception de sites, agents IA, logiciels, maintenance), puis
 * la boutique (formations et livres numériques).
 */
export function otherServices(): OtherServiceItem[] {
  const services = [...ALL_SERVICE_FAMILIES]
    .sort((a, b) => a.order - b.order)
    .map((family) => ({
      title: plain(family.name),
      text: plain(family.tagline),
      href: `${PUBLIC_BASE_URL}/services/${family.slug}`,
    }));
  const shop = (["formation", "ebook"] as const).map((kind) => ({
    title: plain(PRODUCT_KINDS[kind].plural),
    text: plain(PRODUCT_KINDS[kind].description),
    href: `${PUBLIC_BASE_URL}/boutique`,
  }));
  return [...services, ...shop];
}

export const SERVICES_URL = `${PUBLIC_BASE_URL}/services`;
export const SHOP_URL = `${PUBLIC_BASE_URL}/boutique`;
