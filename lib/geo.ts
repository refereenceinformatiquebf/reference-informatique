import "server-only";
import { cookies, headers } from "next/headers";
import { getVerifiedAdmin } from "@/lib/auth/dal";
import {
  TEST_COUNTRY_COOKIE,
  TEST_COUNTRY_ON,
  effectiveCountry,
} from "@/lib/auth/test-country";
import { SITE } from "@/lib/site";
import type { CountryCode } from "@/lib/catalog/types";

/**
 * Pays du visiteur, déterminé côté serveur à partir de l'adresse IP.
 *
 * Sur Vercel, l'en-tête `x-vercel-ip-country` est posé par la plateforme
 * elle-même (un client ne peut pas le falsifier). Hors Vercel, on accepte
 * l'en-tête de Cloudflare. C'est la seule source de vérité pour un visiteur :
 * jamais un paramètre d'URL ni un cookie, trivialement modifiables.
 *
 * Seule exception : le « mode test » du propriétaire (lib/auth/test-country.ts),
 * honoré uniquement avec une session d'administrateur vérifiée.
 *
 * Règle de sécurité (« échec fermé ») : si le pays est inconnu en production,
 * on renvoie `null` et le visiteur est traité comme étranger — il ne voit
 * pas les offres réservées au Burkina Faso.
 *
 * En développement, il n'y a pas d'en-tête : on simule le Burkina Faso, ou
 * le pays donné par DEV_VISITOR_COUNTRY (ex. « FR » pour tester la vue d'un
 * visiteur étranger). Un en-tête `x-vercel-ip-country` explicite reste
 * prioritaire, ce qui permet de tester avec curl.
 */
async function realVisitorCountry(): Promise<CountryCode | null> {
  const h = await headers();
  const raw = h.get("x-vercel-ip-country") ?? h.get("cf-ipcountry");

  if (raw && /^[A-Za-z]{2}$/.test(raw)) {
    const code = raw.toUpperCase();
    // XX = inconnu, T1 = réseau Tor (Cloudflare) : on ne peut rien en conclure.
    if (code !== "XX" && code !== "T1") return code;
  }

  if (process.env.NODE_ENV !== "production") {
    return (process.env.DEV_VISITOR_COUNTRY ?? SITE.homeCountry).toUpperCase();
  }

  return null;
}

/**
 * Pays vu par le site, et mode test du propriétaire (lib/auth/test-country.ts). La session n'est
 * interrogée que si le cookie du mode test est présent : les visiteurs ordinaires ne paient rien de plus.
 */
async function resolveVisitor() {
  const real = await realVisitorCountry();
  const cookie = (await cookies()).get(TEST_COUNTRY_COOKIE)?.value;
  const adminVerified =
    cookie === TEST_COUNTRY_ON ? (await getVerifiedAdmin()) !== null : false;
  return effectiveCountry({ real, cookie, adminVerified });
}

export async function getVisitorCountry(): Promise<CountryCode | null> {
  return (await resolveVisitor()).country;
}

/** Vrai quand le propriétaire (administrateur vérifié) a activé le mode test : il est vu comme au Burkina. */
export async function isOwnerTestMode(): Promise<boolean> {
  return (await resolveVisitor()).testMode;
}

/** Vrai pour un visiteur du Burkina Faso. */
export function isHomeCountry(country: CountryCode | null) {
  return country === SITE.homeCountry;
}
