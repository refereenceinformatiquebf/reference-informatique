/**
 * Faits d'identité du site — une seule source pour le nom, l'adresse, les
 * numéros de contact. Toute page ou tout email qui a besoin d'un de ces
 * éléments le lit ici, jamais en dur.
 */

import { whatsappDigits } from "@/lib/phone";

const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "22675789737";

export const SITE = {
  name: "Référence Informatique",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  description:
    "Création de sites web, agents IA, automatisation et maintenance informatique. Formations et ressources numériques. Burkina Faso.",
  /** Numéro WhatsApp, sans « + » (format wa.me). */
  whatsapp: whatsappNumber,
  phoneInternational: `+${whatsappNumber}`,
  /** Même numéro, lisible : +226 75 78 97 37. */
  phoneDisplay: `+${whatsappNumber.replace(
    /^(\d{3})(\d{2})(\d{2})(\d{2})(\d{2})$/,
    "$1\u00A0$2\u00A0$3\u00A0$4\u00A0$5",
  )}`,
  /** Pays où les clés de formations (livraison physique) sont proposées. */
  homeCountry: "BF",
} as const;

/** Lien WhatsApp avec message prérempli. */
export function whatsappLink(message?: string) {
  const base = `https://wa.me/${SITE.whatsapp}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

/**
 * Lien WhatsApp vers le numéro d'un CLIENT (et non celui de l'entreprise),
 * pour l'administration. Le numéro est nettoyé ; s'il n'a pas d'indicatif
 * pays, on ajoute celui du pays du client (`country`, quand on le connaît),
 * sinon celui du Burkina Faso (226, pour 8 chiffres). Un indicatif que le client
 * a retapé en plus de celui du sélecteur (« +226 +226 70… ») n'est jamais
 * doublé : voir whatsappDigits (lib/phone.ts).
 */
export function whatsappLinkTo(
  phone: string,
  message?: string,
  country?: string | null,
) {
  const digits = whatsappDigits(phone, country) ?? phone.replace(/\D/g, "");
  const base = `https://wa.me/${digits}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
