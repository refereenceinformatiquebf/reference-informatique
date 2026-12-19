/**
 * « Mode test » du propriétaire : voir et commander comme un visiteur du Burkina Faso depuis n'importe
 * quel pays, pour essayer le vrai parcours (formulaire, paiement, e-mails) avant de le laisser au public.
 *
 * Décision PURE (aucune session ni cookie lu ici) : le serveur lui passe ce qu'il sait. Le cookie n'est
 * qu'une PRÉFÉRENCE ; seul, il ne donne aucun droit. Il n'est honoré que pour un administrateur dont la
 * session est vérifiée (double authentification comprise, voir getVerifiedAdmin). Pour tout autre visiteur
 * — client, assistant, inconnu, ou quelqu'un qui aurait recopié le cookie — le pays reste celui de son
 * adresse IP.
 *
 * Le cookie est lisible par le navigateur (il alimente le petit bandeau « Mode test » qui rappelle que le
 * mode est actif) ; il expire seul au bout de douze heures pour qu'on ne l'oublie pas.
 */
import { SITE } from "@/lib/site";
import type { CountryCode } from "@/lib/catalog/types";

export const TEST_COUNTRY_COOKIE = "ri_test_burkina";
export const TEST_COUNTRY_MAX_AGE_SECONDS = 12 * 60 * 60;

/** Ce que le cookie doit valoir pour être pris en compte. */
export const TEST_COUNTRY_ON = "1";

export function effectiveCountry(input: {
  /** Pays déduit de l'adresse IP (null : inconnu). */
  real: CountryCode | null;
  cookie: string | undefined;
  /** Session d'un administrateur vérifié (double authentification validée). */
  adminVerified: boolean;
}): { country: CountryCode | null; testMode: boolean } {
  if (input.cookie === TEST_COUNTRY_ON && input.adminVerified) {
    return { country: SITE.homeCountry.toUpperCase(), testMode: true };
  }
  return { country: input.real, testMode: false };
}
