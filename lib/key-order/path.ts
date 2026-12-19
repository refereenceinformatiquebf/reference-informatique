/** Le produit que vend la page de la clé, et son adresse. Sans aucune dépendance : l'en-tête du site (chargé partout) le lit. */
export const KEY_SLUG = "cle-formations-completes";
export const KEY_PATH = `/${KEY_SLUG}`;
/** Le formulaire de commande, sur sa propre page : tous les boutons « Je commande » l'ouvrent. */
export const KEY_ORDER_PATH = `${KEY_PATH}/commander`;
