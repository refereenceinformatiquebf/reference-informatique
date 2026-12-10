/**
 * « Voir comme un assistant » : le propriétaire ouvre l'espace de l'assistant exactement tel que
 * l'assistant le voit, EN LECTURE SEULE. Décision PURE (aucune base, aucune session, aucun cookie
 * lu ici) : le serveur lui passe ce qu'il sait, ce qui la rend testable seule.
 *
 * Le cookie n'est qu'une PRÉFÉRENCE : seul, il ne donne aucun droit. Il n'est honoré que si la
 * session est celle d'un administrateur qui a validé sa double authentification ET que la cible
 * est bien un assistant. Les ACTIONS n'utilisent jamais cette décision (elles restent strictes,
 * voir requireAssistant) : en aperçu, rien ne peut être fait à la place de l'assistant.
 */
import type { AppRole } from "@/lib/auth/access";

export const PREVIEW_COOKIE = "ri_voir_comme";
/** Deux heures : un aperçu se fait en passant, il ne doit pas rester ouvert indéfiniment. */
export const PREVIEW_MAX_AGE_SECONDS = 2 * 60 * 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isPreviewTarget(value: string | undefined): value is string {
  return typeof value === "string" && UUID.test(value);
}

export type AssistantViewResult<Viewer, Assistant> =
  /** L'assistant lui-même, sur son espace. */
  | { mode: "self"; profile: Viewer }
  /** Le propriétaire, en aperçu : `profile` est l'ASSISTANT regardé, `admin` celui qui regarde. */
  | { mode: "preview"; profile: Assistant; admin: Viewer }
  | { mode: "denied" };

export async function resolveAssistantView<
  Viewer extends { role: AppRole },
  Assistant extends { role: AppRole },
>(input: {
  viewer: Viewer;
  cookie: string | undefined;
  /** Double authentification validée (les mêmes règles que requireAdmin). */
  adminVerified: () => Promise<boolean>;
  loadAssistant: (id: string) => Promise<Assistant | null>;
}): Promise<AssistantViewResult<Viewer, Assistant>> {
  if (input.viewer.role === "ASSISTANT") {
    return { mode: "self", profile: input.viewer };
  }
  if (input.viewer.role !== "ADMIN") return { mode: "denied" };
  if (!isPreviewTarget(input.cookie)) return { mode: "denied" };
  if (!(await input.adminVerified())) return { mode: "denied" };
  const assistant = await input.loadAssistant(input.cookie);
  if (!assistant || assistant.role !== "ASSISTANT") return { mode: "denied" };
  return { mode: "preview", profile: assistant, admin: input.viewer };
}
