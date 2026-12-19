/**
 * Les textes de la page de vente de la clé. Chaque affirmation vient de la fiche du produit
 * (lib/catalog/keys.ts), de l'affiche du propriétaire ou de la façon dont le site vend déjà ses clés :
 * aucun chiffre, avis ni délai inventé. Le prix, le contenu, la FAQ et le témoignage sont lus dans le
 * catalogue par la page : ils ne sont JAMAIS recopiés ici.
 *
 * Écriture : « vous », phrases courtes, une idée par phrase, des situations que le client a déjà vécues.
 */
import type { IconKey } from "@/lib/catalog/types";
import type { Faq } from "@/lib/catalog/types";

/** « Plus de 1 700 clients satisfaits » : chiffre donné par le propriétaire (19 décembre 2026). */
export const CLIENTS_CLAIM = "1 700+";

/** Second numéro WhatsApp de l'affiche du propriétaire. */
export const SECOND_WHATSAPP = {
  digits: "22673774086",
  display: "+226 73 77 40 86",
};

export const HERO = {
  eyebrow: "Clé USB VIP · 64 Go · 11 formations",
  title:
    "Excel avancé, Word, PowerPoint, IA, anglais : 11 formations sur une seule clé USB.",
  lead: "Tableaux de bord, tableaux croisés dynamiques, documents et présentations soignés : vous apprenez à le faire vous-même, comme un professionnel. Vous branchez la clé, vous lancez une vidéo, sans internet et à votre rythme.",
  cta: "Je commande ma clé",
  /** Sous le bouton : ce qui se passe selon la ville (la livraison est gratuite partout). */
  bullets: [
    "Livraison gratuite partout au Burkina Faso",
    "À Ouagadougou : payez à la livraison, ou en ligne si vous préférez",
    "Autres villes : expédition gratuite après paiement en ligne",
  ],
  /** Les mêmes, pour un visiteur à l'étranger : il commande pour un proche et paie en ligne. */
  bulletsAbroad: [
    "Vous payez en ligne, votre proche reçoit la clé",
    "Livraison gratuite partout au Burkina Faso",
    "À Ouagadougou nous livrons, dans les autres villes nous expédions",
  ],
};

/** Textes du choix de paiement dans le formulaire. */
export const PAYMENT = {
  livraisonTitle: "Livraison à Ouagadougou",
  delivery: "Payer à la livraison",
  deliveryHint:
    "Vous ne payez rien maintenant : vous réglez à la réception de votre clé.",
  deliveryHintRelative:
    "Rien à payer maintenant : la personne qui reçoit la clé règle à la réception.",
  abroad:
    "Vous commandez depuis l'étranger : le paiement se fait en ligne et la clé est remise à la personne de votre choix au Burkina Faso.",
  online: "Payer maintenant en ligne",
  onlineHint:
    "Vous serez redirigé vers une page de paiement sécurisée : Mobile Money ou carte bancaire.",
  expedition: (city: string) =>
    `Expédition vers ${city}. Nous expédions votre clé gratuitement dès que votre paiement en ligne est confirmé.`,
  chooseCity:
    "Choisissez votre ville : à Ouagadougou nous livrons, ailleurs nous expédions.",
  emailOnline: "E-mail (pour le reçu de paiement)",
  emailOptional: "E-mail (facultatif)",
  totalNow: "À payer maintenant",
  totalDelivery: "À payer à la livraison",
  totalRelative: "À payer à la réception",
};

export const STATS: { value: string; label: string }[] = [
  { value: CLIENTS_CLAIM, label: "clients satisfaits" },
  { value: "11", label: "formations" },
  { value: "100", label: "livres PDF" },
  { value: "64 Go", label: "de contenus" },
];

export const PROBLEMS = {
  title: "Vous vous reconnaissez peut-être dans l'une de ces situations",
  items: [
    {
      title: "L'offre d'emploi demande « Excel ».",
      text: "Presque toutes les offres de bureau demandent Excel, Word ou PowerPoint. Vous vous en servez un peu, mais pas assez pour le dire avec assurance.",
    },
    {
      title: "Une tâche de dix minutes vous en prend cent vingt.",
      text: "Un tableau qui refuse de calculer, un rapport mal mis en page, une présentation brouillonne : chaque fois, des heures perdues.",
    },
    {
      title: "Les autres utilisent l'IA, et vous regardez.",
      text: "ChatGPT et l'intelligence artificielle changent déjà la façon de travailler. Sans mode d'emploi, on ne sait pas par où commencer.",
    },
    {
      title: "Se former en ligne coûte des mégas.",
      text: "Les vidéos qui s'arrêtent, le forfait qui fond, la connexion qui lâche au mauvais moment : on abandonne avant d'avoir fini.",
    },
    {
      title: "Tout est éparpillé.",
      text: "Des vidéos prises au hasard, des PDF perdus, aucun parcours du débutant à l'avancé. On ne sait jamais quoi regarder ensuite.",
    },
  ],
  verdict: "Cette clé règle ces cinq problèmes d'un coup.",
};

export const SOLUTION = {
  eyebrow: "La solution",
  title: "Une clé. Tout est dessus.",
  paragraphs: [
    "Nous avons réuni, dans un ordre qui a du sens, les formations les plus utiles au travail et en affaires : la bureautique, l'intelligence artificielle, le marketing digital, l'anglais, la création visuelle et la vidéo.",
    "Vous branchez la clé à votre ordinateur, vous lancez une vidéo, vous apprenez. Pas d'abonnement, pas de forfait internet, pas d'installation particulière. Et comme la clé est à vous, vous revoyez chaque leçon autant de fois que vous voulez.",
  ],
};

export const MODULES = {
  eyebrow: "Ce que contient votre clé",
  title: "Ce que vous allez gagner, formation par formation",
  lead: "11 formations qui commencent à zéro et montent jusqu'au niveau avancé. Vous choisissez par où commencer.",
};

/** Le module que les clients regardent en premier : mis en avant au-dessus de la liste. */
export const EXCEL = {
  eyebrow: "Excel avancé",
  title: "Sur Excel, vous n'allez plus tâtonner",
  lead: "Avec cette formation, vous êtes à l'aise pour le faire vous-même, et de façon professionnelle.",
  gains: [
    {
      title: "Des tableaux de bord clairs",
      text: "Vos chiffres se lisent d'un coup d'œil. Votre chef, votre client ou votre associé comprend tout de suite.",
    },
    {
      title: "Les tableaux croisés dynamiques",
      text: "Des centaines de lignes résumées en quelques clics, là où vous passiez la journée à compter.",
    },
    {
      title: "Les calculs et les formules",
      text: "Vous écrivez la bonne formule au bon endroit, et Excel fait le travail à votre place.",
    },
    {
      title: "Les macros et les analyses",
      text: "Vous automatisez les tâches qui reviennent chaque semaine et vous gagnez des heures.",
    },
  ],
};

/** Ce que la personne gagne, module par module (clé = nom exact dans le catalogue). */
export const MODULE_OUTCOMES: Record<string, string> = {
  "Excel simple":
    "Vous saisissez, calculez et présentez vos chiffres proprement : caisse, stock, notes ou budget, sans calculatrice à côté.",
  "Excel avancé":
    "Vous maîtrisez les calculs, les tableaux croisés dynamiques et les tableaux de bord. Vous le faites vous-même, de façon professionnelle, sans chercher à tâtons à chaque fois.",
  "Word de A à Z":
    "Vos lettres, rapports, CV et mémoires sont propres dès le premier essai. Plus de soirée perdue à remettre une page en ordre.",
  "PowerPoint de A à Z":
    "Vous présentez avec assurance : des diapositives claires qui retiennent l'attention devant un jury, un chef ou un client.",
  "Intelligence artificielle":
    "Vous prenez une longueur d'avance : vous savez confier à l'IA une partie de votre travail et vous gagnez du temps chaque jour.",
  ChatGPT:
    "Vous savez quoi lui demander pour obtenir une réponse vraiment utile : lettres, idées, résumés et plans en quelques minutes.",
  "Marketing digital et business en ligne":
    "Vous savez trouver des clients et vendre sur internet, pour faire grandir votre activité ou lancer la vôtre.",
  Anglais:
    "Vous comprenez mieux et vous osez parler : un vrai plus pour un emploi, un concours, un voyage ou un client étranger.",
  "100 meilleurs livres PDF pour entreprendre":
    "Vous avez toute une bibliothèque sous la main pour penser, décider et diriger comme un entrepreneur.",
  "Infographie et design avec Canva":
    "Vous créez vous-même vos affiches et vos visuels, sans payer un graphiste à chaque publication.",
  "Montage vidéo avec CapCut":
    "Vous montez vous-même des vidéos qui retiennent l'attention, pour votre activité, vos réseaux ou vos clients.",
};

/** Pastille de chaque module : lettre(s) et couleur (reconnaissables d'un coup d'œil). */
export const MODULE_TILES: Record<
  string,
  { glyph: string; background: string; color?: string }
> = {
  "Excel simple": { glyph: "X", background: "#107C41" },
  "Excel avancé": { glyph: "X+", background: "#0B5A2E" },
  "Word de A à Z": { glyph: "W", background: "#185ABD" },
  "PowerPoint de A à Z": { glyph: "P", background: "#C43E1C" },
  "Intelligence artificielle": { glyph: "IA", background: "#0B1F3A" },
  ChatGPT: { glyph: "GPT", background: "#10A37F" },
  "Marketing digital et business en ligne": {
    glyph: "€",
    background: "#B45309",
  },
  Anglais: { glyph: "EN", background: "#012169" },
  "100 meilleurs livres PDF pour entreprendre": {
    glyph: "PDF",
    background: "#1565C0",
  },
  "Infographie et design avec Canva": { glyph: "Ca", background: "#00849C" },
  "Montage vidéo avec CapCut": { glyph: "CC", background: "#111827" },
};

export const WHY = {
  eyebrow: "Pourquoi cette clé",
  title: "Pensée pour apprendre vraiment, pas pour s'abonner",
  items: [
    {
      icon: "hors-ligne" as IconKey,
      title: "Sans internet",
      text: "Vous branchez, vous apprenez. Aucun forfait à acheter, aucune coupure qui vous arrête en pleine leçon.",
    },
    {
      icon: "acces-a-vie" as IconKey,
      title: "À vous pour toujours",
      text: "Pas d'abonnement, pas de date de fin. Vous revoyez chaque leçon autant de fois que vous en avez besoin.",
    },
    {
      icon: "video" as IconKey,
      title: "Des vidéos claires, étape par étape",
      text: "Des vidéos en haute définition et des manuels PDF, du niveau débutant au niveau avancé.",
    },
    {
      icon: "certificat" as IconKey,
      title: "Une attestation de formation",
      text: "Après chaque module terminé, vous recevez une attestation qui prouve ce que vous avez appris.",
    },
    {
      icon: "livraison" as IconKey,
      title: "Livrée ou expédiée, gratuitement",
      text: "À Ouagadougou, nous vous livrons à domicile ou au bureau. Dans les autres villes, nous expédions la clé. Dans les deux cas, vous ne payez rien pour la livraison.",
    },
    {
      icon: "support" as IconKey,
      title: "Une vraie personne vous répond",
      text: "Une question avant ou après l'achat ? Écrivez-nous sur WhatsApp, vous parlez à quelqu'un.",
    },
  ],
};

export const BOX = {
  eyebrow: "Dans votre colis",
  title: "Ce que vous recevez",
  items: [
    "Une clé USB HP de 64 Go (USB 3.0), prête à brancher",
    "11 formations en vidéo HD, avec leurs manuels PDF",
    "100 livres PDF pour entreprendre",
    "Une attestation de formation après chaque module terminé",
    "L'assistance WhatsApp après votre achat",
    "La livraison à Ouagadougou ou l'expédition vers les autres villes, gratuite",
  ],
};

export const STEPS = {
  eyebrow: "Comment ça se passe",
  title: "De la commande à votre premier cours",
  items: [
    {
      title: "Vous remplissez le formulaire",
      text: "Une minute suffit : votre nom, votre numéro WhatsApp, votre ville, votre adresse et le jour qui vous arrange.",
    },
    {
      title: "Vous choisissez comment payer",
      text: "À Ouagadougou, vous payez à la livraison, ou en ligne si vous préférez. Dans les autres villes, vous payez en ligne tout de suite, par Mobile Money ou carte bancaire.",
    },
    {
      title: "Nous vous contactons sur WhatsApp",
      text: "Nous confirmons avec vous l'adresse et le jour de livraison ou d'expédition.",
    },
    {
      title: "Vous recevez votre clé, vous apprenez",
      text: "Livraison gratuite à domicile ou au bureau à Ouagadougou, expédition gratuite vers les autres villes. Vous branchez la clé et vous commencez.",
    },
  ],
};

export const KNOW = {
  title: "À savoir avant de commander",
  items: [
    "La clé délivre une attestation de formation, pas un diplôme d'État.",
    "Elle se branche sur un ordinateur Windows ou Mac.",
    "La livraison est gratuite, et uniquement au Burkina Faso : livraison à Ouagadougou, expédition vers les autres villes.",
    "À Ouagadougou, vous pouvez payer à la livraison. Dans les autres villes, la clé est expédiée une fois le paiement en ligne effectué.",
    "Vous êtes à l'étranger ? Vous pouvez commander pour un proche au Burkina Faso, en payant en ligne.",
  ],
};

export const FORM = {
  eyebrow: "Commander",
  title: "Commandez votre clé en une minute",
  lead: "Pour vous ou pour un proche. À Ouagadougou, nous livrons ; dans les autres villes, nous expédions la clé après le paiement en ligne. Nous vous contactons ensuite sur WhatsApp pour tout confirmer.",
  submit: "Je commande ma clé",
  legal:
    "En commandant, vous acceptez nos conditions générales de vente. Vos informations ne servent qu'à vous livrer.",
};

export const FINAL = {
  title: "Votre clé vous attend.",
  text: "Se former commence par un premier pas. Le vôtre prend une minute, et nous vous contactons ensuite sur WhatsApp pour tout confirmer.",
  cta: "Je commande ma clé",
};

/** Affiché aux visiteurs hors du Burkina Faso : ils commandent pour un proche. */
export const DIASPORA = {
  title: "Vous êtes hors du Burkina Faso ?",
  text: "Commandez pour un proche : vous payez en ligne, nous lui remettons la clé au Burkina Faso.",
};

/**
 * Questions propres à cette page. Les deux premières REMPLACENT celles de la fiche du produit (même
 * intitulé), qui ne distinguent pas la livraison à Ouagadougou de l'expédition vers les autres villes.
 */
export const PAGE_FAQ: Faq[] = [
  {
    question: "Comment se passe la livraison ?",
    answer:
      "À Ouagadougou, nous vous livrons gratuitement, à domicile ou au bureau, sous 24 à 48 h après la confirmation de votre commande. Dans les autres villes du Burkina Faso, nous expédions la clé gratuitement une fois votre paiement en ligne effectué, et nous vous indiquons le délai sur WhatsApp.",
  },
  {
    question: "Comment puis-je payer ?",
    answer:
      "À Ouagadougou, vous choisissez : payer à la livraison, ou payer tout de suite en ligne. Dans les autres villes, le paiement se fait en ligne avant l'expédition, sur une page sécurisée, par Mobile Money ou carte bancaire. Nous ne voyons jamais vos codes.",
  },
  {
    question: "Puis-je choisir le jour de ma livraison ?",
    answer:
      "Oui. Dans le formulaire, vous indiquez le jour qui vous arrange, ou « le plus tôt possible ». Nous le confirmons avec vous sur WhatsApp.",
  },
  {
    question: "Je suis hors du Burkina Faso, puis-je commander ?",
    answer:
      "Oui, pour une personne au Burkina Faso. Vous indiquez son nom, son numéro et son lieu de livraison, vous payez en ligne, et nous lui remettons la clé.",
  },
];

/** Page de remerciement : seulement les commandes à payer à la livraison (le paiement en ligne revient sur /commande/retour). */
export const THANKS = {
  title: (firstName: string) =>
    `Merci ${firstName}, votre commande est enregistrée`,
  lead: "Vous payez à la réception de votre clé. Nous vous écrivons sur WhatsApp pour confirmer votre livraison : gardez votre téléphone à portée de main.",
  leadRelative: (recipient: string) =>
    `La clé sera remise à ${recipient}, qui paie à la réception. Nous vous écrivons sur WhatsApp pour confirmer la livraison.`,
  nextRelative: (recipient: string) => [
    "Nous vous écrivons sur WhatsApp pour confirmer l'adresse et le jour de livraison.",
    `Nous livrons gratuitement ${recipient} à Ouagadougou, à domicile ou au bureau.`,
    `${recipient} paie à la réception de la clé.`,
  ],
  next: [
    "Nous vous écrivons sur WhatsApp pour confirmer l'adresse et le jour de livraison.",
    "Nous vous livrons gratuitement à Ouagadougou, à domicile ou au bureau.",
    "Vous payez à la réception de votre clé.",
  ],
};
