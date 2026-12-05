/**
 * Fournisseur d'envoi des emails du site : Resend (RESEND_API_KEY) en priorité —
 * c'est lui qui envoie en production —, Brevo (BREVO_API_KEY) seulement en repli
 * si Resend n'est pas configuré, sinon aucun (développement : rien ne part).
 */
export type EmailProvider = "resend" | "brevo";

export const EMAIL_PROVIDER_NAMES: Record<EmailProvider, string> = {
  resend: "Resend",
  brevo: "Brevo",
};

export function activeEmailProvider(
  env: Record<string, string | undefined> = process.env,
): EmailProvider | null {
  if (env.RESEND_API_KEY) return "resend";
  if (env.BREVO_API_KEY) return "brevo";
  return null;
}

type ResendDomain = { name?: string; status?: string };

/**
 * Lit la réponse de Resend à GET /domains pour dire si l'envoi est en état de
 * marche. Une clé « envoi seul » (la plus prudente) n'a pas le droit de lister
 * les domaines : Resend répond alors 401 « restricted_api_key », ce qui prouve
 * justement que la clé est valide.
 */
export function interpretResendDomains(
  status: number,
  body: unknown,
  sender: string,
): { level: "ok" | "warning" | "error"; detail: string } {
  const payload = (body && typeof body === "object" ? body : {}) as {
    name?: string;
    message?: string;
    data?: ResendDomain[];
  };
  // Une clé inconnue reçoit 400 « API key is invalid » (et non 401).
  if (
    status === 400 &&
    payload.name === "validation_error" &&
    /api key/i.test(payload.message ?? "")
  ) {
    return {
      level: "error",
      detail: "Resend refuse la clé (invalide ou révoquée).",
    };
  }
  if (status === 401 || status === 403) {
    return payload.name === "restricted_api_key"
      ? {
          level: "ok",
          detail: `Clé d'envoi acceptée par Resend (accès limité à l'envoi). Expéditeur : ${sender}.`,
        }
      : {
          level: "error",
          detail: "Resend refuse la clé (invalide ou révoquée).",
        };
  }
  if (status < 200 || status >= 300) {
    return {
      level: "warning",
      detail: `Resend répond avec le code ${status}.`,
    };
  }
  const domain = sender.split("@")[1]?.toLowerCase() ?? "";
  const found = (payload.data ?? []).find(
    (item) => item.name?.toLowerCase() === domain,
  );
  if (!found) {
    return {
      level: "warning",
      detail: `Le domaine ${domain} n'est pas déclaré chez Resend : les emails risquent d'être refusés.`,
    };
  }
  if (found.status !== "verified") {
    return {
      level: "warning",
      detail: `Domaine ${domain} chez Resend : statut « ${found.status ?? "inconnu"} » (il doit être « verified »).`,
    };
  }
  return {
    level: "ok",
    detail: `Compte joignable, domaine ${domain} vérifié. Expéditeur : ${sender}.`,
  };
}
