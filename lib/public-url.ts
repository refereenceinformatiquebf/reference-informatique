/**
 * Adresse publique canonique, pour tout ce qui est imprimé ou partagé (QR code,
 * PDF, e-mail, lien copié). Jamais `SITE.url`, qui vaut localhost en développement
 * et sur les aperçus : un QR gravé sur une attestation doit rester valable quel
 * que soit l'environnement qui l'a généré.
 */
export const PUBLIC_BASE_URL = "https://www.reference-informatique.com";
