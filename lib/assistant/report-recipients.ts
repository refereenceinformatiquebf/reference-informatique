/**
 * Qui reçoit le rapport « commandes à relancer » : l'adresse du compte de chaque assistant, PLUS les
 * adresses supplémentaires du réglage `assistant_report_extra_emails` (par exemple un assistant qui veut
 * le recevoir sur deux boîtes, le temps de s'installer). Un seul compte reste : ses ventes et sa
 * commission ne sont pas coupées en deux. Pure : sans doublon (majuscules ignorées), et une adresse mal
 * écrite est ignorée au lieu de faire échouer l'envoi aux autres.
 */
import { z } from "zod";

export const EXTRA_REPORT_EMAILS_KEY = "assistant_report_extra_emails";

type Recipient = { email: string; name?: string };

const email = z.email();

export function reportRecipients(
  accounts: readonly Recipient[],
  extra: unknown,
): Recipient[] {
  const extras: Recipient[] = (Array.isArray(extra) ? extra : [])
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim().toLowerCase())
    .filter((value) => email.safeParse(value).success)
    .map((value) => ({ email: value }));
  const seen = new Set<string>();
  return [...accounts, ...extras].filter((recipient) => {
    const key = recipient.email.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
