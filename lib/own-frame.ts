/**
 * Pages qui ont leur PROPRE cadre (menu latéral + barre supérieure) : le site public n'y ajoute ni
 * son en-tête, ni son bandeau d'annonce, ni son pied de page. Sans cela, la page affichait deux
 * en-têtes l'un au-dessus de l'autre (celui du site, puis celui de l'espace).
 *
 *  - l'administration (/admin) et l'espace de l'assistant (/assistant) ;
 *  - leurs fixtures de démonstration (/dev/…, hors production), pour que les tests visuels voient
 *    exactement le même cadre qu'en production.
 */
const ROOTS = ["/admin", "/assistant"];
const FIXTURE_PREFIXES = ["/dev/admin-", "/dev/assistant"];
const FIXTURES = ["/dev/attestations", "/dev/clients-whatsapp", "/dev/equipe"];

const inside = (pathname: string, root: string) =>
  pathname === root || pathname.startsWith(`${root}/`);

export function hasOwnFrame(pathname: string): boolean {
  if (ROOTS.some((root) => inside(pathname, root))) return true;
  if (FIXTURE_PREFIXES.some((prefix) => pathname.startsWith(prefix)))
    return true;
  return FIXTURES.some((fixture) => inside(pathname, fixture));
}
