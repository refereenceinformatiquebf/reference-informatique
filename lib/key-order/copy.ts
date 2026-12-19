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

/** Chiffre donné par le propriétaire sur son affiche (« +1000 clients satisfaits »). */
export const CLIENTS_CLAIM = "+1 000";

/** Second numéro WhatsApp de l'affiche du propriétaire. */
export const SECOND_WHATSAPP = {
  digits: "22673774086",
  display: "+226 73 77 40 86",
};

export const HERO = {
  eyebrow: "Clé USB VIP · 64 Go · 11 formations",
  title:
    "Excel, Word, PowerPoint, IA, anglais : 11 formations sur une seule clé USB.",
  lead: "Vous la branchez, vous lancez une vidéo, vous apprenez : sans internet, à votre rythme, du niveau débutant au niveau avancé. Livraison gratuite partout au Burkina Faso.",
  cta: "Je commande ma clé",
  reassurance:
    "Aucun paiement maintenant : nous vous contactons sur WhatsApp pour confirmer.",
};

export const STATS: { value: string; label: string }[] = [
  { value: CLIENTS_CLAIM, label: "clients satisfaits" },
  { value: "11", label: "formations" },
  { value: "100+", label: "livres PDF" },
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
  title: "11 formations, quatre familles",
  lead: "Les formations commencent à zéro et montent jusqu'au niveau avancé. Vous choisissez par où commencer.",
};

/** Ce que l'on saura faire, module par module (clé = nom exact dans le catalogue). */
export const MODULE_OUTCOMES: Record<string, string> = {
  "Excel simple": "Saisir, calculer et présenter vos données sans vous perdre.",
  "Excel avancé":
    "Formules, tableaux croisés dynamiques, macros et analyses : le niveau que les employeurs recherchent.",
  "Word de A à Z":
    "Rédiger, mettre en page et envoyer des documents soignés, avec styles et publipostage.",
  "PowerPoint de A à Z":
    "Construire des présentations professionnelles, claires et percutantes.",
  "Intelligence artificielle":
    "Comprendre l'IA et l'utiliser dès demain dans votre travail.",
  ChatGPT: "Écrire de bons prompts et automatiser vos tâches répétitives.",
  "Marketing digital et business en ligne":
    "Trouver des clients et vendre sur internet.",
  Anglais: "Progresser en anglais, du niveau débutant au niveau avancé.",
  "100 meilleurs livres PDF pour entreprendre":
    "Développer votre leadership et vos compétences, livre après livre.",
  "Infographie et design avec Canva":
    "Créer des affiches, des visuels et des documents soignés sans être graphiste.",
  "Montage vidéo avec CapCut":
    "Monter des vidéos professionnelles, depuis votre ordinateur ou votre téléphone.",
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
      title: "Livrée chez vous, gratuitement",
      text: "À domicile ou au bureau, partout au Burkina Faso. Vous n'avez rien à débourser pour la livraison.",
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
    "Plus de 100 livres PDF pour entreprendre",
    "Une attestation de formation après chaque module terminé",
    "L'assistance WhatsApp après votre achat",
    "La livraison, gratuite",
  ],
};

export const STEPS = {
  eyebrow: "Comment ça se passe",
  title: "De la commande à votre premier cours",
  items: [
    {
      title: "Vous remplissez le formulaire",
      text: "Une minute suffit : votre nom, votre numéro WhatsApp, votre adresse de livraison et le jour qui vous arrange. Vous ne payez rien à ce moment-là.",
    },
    {
      title: "Nous vous écrivons sur WhatsApp",
      text: "Nous confirmons avec vous l'adresse, le jour de livraison et la façon de payer.",
    },
    {
      title: "Vous payez par Mobile Money",
      text: "Par Orange Money, Wave ou Moov Money, puis vous nous envoyez votre reçu.",
    },
    {
      title: "On vous livre, vous apprenez",
      text: "La livraison est gratuite, à domicile ou au bureau, sous 24 à 48 h après la confirmation de votre paiement. Vous branchez la clé et vous commencez.",
    },
  ],
};

export const KNOW = {
  title: "À savoir avant de commander",
  items: [
    "La clé délivre une attestation de formation, pas un diplôme d'État.",
    "Elle se branche sur un ordinateur Windows ou Mac. Sur un téléphone, il faut un adaptateur OTG.",
    "La livraison est gratuite, et uniquement au Burkina Faso.",
    "Envoyer le formulaire ne vous engage à rien : vous payez après notre message de confirmation.",
  ],
};

export const FORM = {
  eyebrow: "Commander",
  title: "Commandez votre clé en une minute",
  lead: "Remplissez ce formulaire. Nous vous écrivons ensuite sur WhatsApp pour confirmer votre livraison et le paiement par Orange Money, Wave ou Moov Money. Vous ne payez rien maintenant.",
  submit: "Je commande ma clé",
  legal:
    "En commandant, vous acceptez nos conditions générales de vente. Vos informations ne servent qu'à vous livrer.",
};

export const FINAL = {
  title: "Votre clé vous attend.",
  text: "Se former commence par un premier pas. Le vôtre prend une minute, et vous ne payez rien maintenant : nous vous contactons d'abord sur WhatsApp pour tout confirmer.",
  cta: "Je commande ma clé",
};

export const ABROAD = {
  title: "Cette offre est réservée au Burkina Faso",
  text: "La clé est livrée uniquement au Burkina Faso, et le formulaire de commande n'est proposé qu'aux visiteurs qui s'y trouvent. Si vous avez une question, vous pouvez nous écrire sur WhatsApp.",
};

/** Deux questions propres à cette page, ajoutées à celles de la fiche du produit. */
export const EXTRA_FAQ: Faq[] = [
  {
    question: "Puis-je choisir le jour de ma livraison ?",
    answer:
      "Oui. Dans le formulaire, vous indiquez le jour qui vous arrange, ou « le plus tôt possible ». Nous le confirmons avec vous sur WhatsApp.",
  },
  {
    question: "Je suis hors du Burkina Faso, puis-je commander ?",
    answer:
      "Pas pour le moment : la clé est livrée uniquement au Burkina Faso.",
  },
  {
    question: "Puis-je utiliser la clé sur mon téléphone ?",
    answer:
      "La clé se branche sur un ordinateur Windows ou Mac. Sur un téléphone, il vous faut un adaptateur OTG (en vente partout).",
  },
];

export const THANKS = {
  title: (firstName: string) =>
    `Merci ${firstName}, votre commande est enregistrée`,
  lead: "Nous vous écrivons sur WhatsApp pour confirmer votre livraison et le paiement. Gardez votre téléphone à portée de main.",
  next: [
    "Nous vous écrivons sur WhatsApp pour confirmer l'adresse et le jour de livraison.",
    "Vous payez par Orange Money, Wave ou Moov Money, puis vous nous envoyez votre reçu.",
    "Nous vous livrons gratuitement, sous 24 à 48 h après la confirmation de votre paiement.",
  ],
};
