/**
 * Adresse « technique » d'un client qui commande SANS e-mail (formulaire de la page de vente de la clé :
 * l'adresse est facultative). Un compte a besoin d'une adresse pour exister ; on lui en donne une qui
 * n'est jamais écrite à personne :
 *  - elle est rangée sur notre propre domaine (qui reçoit du courrier : aucune validation ne la refuse) ;
 *  - AUCUN e-mail ne lui est jamais envoyé (voir sendEmail, lib/email/send.ts) ;
 *  - elle sert aussi à SasPay, qui exige une adresse, quand le client paie en ligne sans en donner
 *    (lib/checkout/pay.ts) ;
 *  - elle n'est jamais affichée : le profil du client garde `email` vide (lib/key-order/server.ts) et
 *    getClientEmail la traite comme « pas d'adresse ».
 * Pure : aucune base, aucun réseau.
 */
const DOMAIN = "reference-informatique.com";
const SHAPE = /^sans-email\.\d{6,15}@reference-informatique\.com$/i;

/** L'adresse technique d'un numéro (chiffres seuls, indicatif compris ou non). */
export function placeholderEmail(phoneDigits: string): string {
  const digits = phoneDigits.replace(/\D/g, "");
  return `sans-email.${digits}@${DOMAIN}`;
}

export function isPlaceholderEmail(email: string | null | undefined): boolean {
  return !!email && SHAPE.test(email.trim());
}
