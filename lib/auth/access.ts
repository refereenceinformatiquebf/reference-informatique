/**
 * Qui a le droit d'ouvrir quoi : une décision PURE (aucune base, aucune session),
 * partagée par le proxy et par les contrôles côté serveur, donc testable à elle
 * seule. Trois rôles : le client, l'assistant (mini-administrateur) et
 * l'administrateur.
 *
 * Principe : l'assistant n'entre jamais dans /admin (même pas une page « entrouverte »),
 * l'administrateur n'a pas besoin de /assistant — SAUF en aperçu (« voir comme », cookie
 * présent) —, un client n'entre ni dans l'un ni dans l'autre. Le cookie ne fait qu'ouvrir la
 * porte ici : la page revérifie tout (administrateur vérifié, cible = assistant).
 */

export type AppRole = "CLIENT" | "ADMIN" | "ASSISTANT";
export type Area = "admin" | "assistant" | "client" | "public";

export const ADMIN_HOME = "/admin";
export const ASSISTANT_HOME = "/assistant";
export const CLIENT_HOME = "/espace-client";

const inside = (pathname: string, root: string) =>
  pathname === root || pathname.startsWith(`${root}/`);

export function areaOf(pathname: string): Area {
  if (inside(pathname, "/admin")) return "admin";
  if (inside(pathname, "/assistant")) return "assistant";
  if (inside(pathname, "/espace-client")) return "client";
  return "public";
}

export type AccessDecision =
  | { allow: true }
  /** Pas de session : on envoie à la connexion, en gardant la page demandée. */
  | { allow: false; to: "/connexion"; keepNext: true }
  /** Session d'un autre rôle : on renvoie chez soi. */
  | { allow: false; to: string; keepNext: false };

/** Page d'accueil de chaque rôle. */
export function homeFor(role: AppRole): string {
  if (role === "ADMIN") return ADMIN_HOME;
  if (role === "ASSISTANT") return ASSISTANT_HOME;
  return CLIENT_HOME;
}

export function decideAccess(
  role: AppRole | null,
  pathname: string,
  options: { viewAs?: boolean } = {},
): AccessDecision {
  const area = areaOf(pathname);
  if (area === "public") return { allow: true };
  if (!role) return { allow: false, to: "/connexion", keepNext: true };

  if (area === "client") return { allow: true };
  if (area === "admin" && role === "ADMIN") return { allow: true };
  if (area === "assistant" && role === "ASSISTANT") return { allow: true };
  if (area === "assistant" && role === "ADMIN" && options.viewAs) {
    return { allow: true };
  }
  return { allow: false, to: homeFor(role), keepNext: false };
}
