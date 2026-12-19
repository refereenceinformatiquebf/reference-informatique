/**
 * Avis des clients de la clé : commentaires laissés sur la publication Facebook de Référence
 * Informatique (captures fournies par le propriétaire, 19 décembre 2026).
 *
 * Règles : rien qui ne vienne d'un vrai message ; noms abrégés, sans photo ; mêmes mots, seules
 * l'orthographe, la grammaire et la ponctuation sont corrigées. Les questions (« c'est combien ? »)
 * et les « intéressé » ne sont pas des avis.
 */
export const REVIEWS: { name: string; text: string }[] = [
  {
    name: "Bibata K.",
    text: "J'ai reçu ma clé depuis Banfora et je suis très satisfaite. Le contenu est très riche en apprentissage. N'hésitez pas à passer vos commandes.",
  },
  {
    name: "Opportune H.",
    text: "Bonsoir. Le contenu est intéressant. Je suis en train de le parcourir. Il y a beaucoup de choses à apprendre. Merci d'avoir initié cette formation.",
  },
  {
    name: "Hermann Y.",
    text: "J'ai reçu ma clé aujourd'hui. Le contenu est très satisfaisant, une fois de plus merci beaucoup.",
  },
  {
    name: "Augusta Y.",
    text: "Merci encore à vous, pour l'efficacité de l'envoi et la disponibilité 😊🙏",
  },
  {
    name: "Ticko Z.",
    text: "Suis vraiment satisfaite, je vous assure !!! Vous êtes les meilleurs, tout est bien détaillé.",
  },
  {
    name: "Djibi G.",
    text: "Je l'ai acheté et j'ai été satisfait, n'hésitez pas à payer.",
  },
  {
    name: "Saïdou O.",
    text: "Oui, bonsoir, je viens de récupérer ma clé de formation. Vous êtes des spécialistes en informatique.",
  },
  {
    name: "Nanwinmala K.",
    text: "J'ai reçu ma clé USB ! Vraiment merci pour votre fidélité ! J'adore !",
  },
  { name: "Abdul M.", text: "J'ai reçu ma clé. C'est vraiment cool." },
  {
    name: "Yakouba S.",
    text: "J'ai pris ça et c'est super 👍👍, je confirme 👌👌👌",
  },
  { name: "Mamadou D.", text: "J'ai reçu ma clé. Vraiment, c'est très cool." },
  { name: "Dizay M.", text: "Satisfait, merci beaucoup 🙌" },
];

/** Deux reçus d'expédition publiés par la boutique : en-tête du transporteur et numéro seulement. */
export const SHIPMENTS: {
  town: string;
  receipt: string;
  image: string;
  height: number;
}[] = [
  {
    town: "Kampti",
    receipt: "GHN-P038906",
    image: "/produits/cles/avis/expedition-kampti.webp",
    height: 150,
  },
  {
    town: "Diébougou",
    receipt: "GHN-C047237",
    image: "/produits/cles/avis/expedition-diebougou.webp",
    height: 160,
  },
];

export const REVIEWS_COPY = {
  title: "Ce que disent nos clients",
  lead: "Plus de 1 700 clients satisfaits. Voici des commentaires laissés sur notre page Facebook.",
  source: "Commentaire Facebook",
  shippingTitle: "Des clés expédiées partout au Burkina",
  shipping: "Expédition à",
};
