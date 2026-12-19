# Prompts — Page de vente de la Clé de Formations Complètes (publicité Facebook)

Écrit pour : une session Claude Code qui n'a pas le contexte des échanges précédents.

Demande du propriétaire (19 décembre 2026) : « Une page de destination pour la clé USB VIP, vers laquelle mène « Profiter de l'offre » sur Facebook : description, contenu, aucun élément générique, au niveau des pages de pack. En bas, un formulaire « Commander maintenant » : nom, prénom, ville, lieu de livraison, numéro WhatsApp, jour de livraison voulu, e-mail facultatif. Réservé au Burkina Faso. Excellents prompts de bout en bout, tu exécutes, tu testes, tu améliores. »

Cible : `C:\reference-informatique\reference-informatique-v2`, adresse `/cle-formations-completes`.

## État : tout est exécuté (chantiers 1 à 6)

| #   | Chantier                               | Résultat                                                                                                                      |
| --- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 1   | Audit : ce que le site sait déjà faire | Le produit existe (`lib/catalog/keys.ts`, 12 000 F, 11 modules, Burkina seulement) ; aucune clé n'avait jamais été commandée  |
| 2   | Architecture et mise en page           | `app/cle-formations-completes/page.tsx` : héros, chiffres, problèmes, solution, 11 formations, colis, étapes, FAQ, formulaire |
| 3   | Rédaction                              | `lib/key-order/copy.ts` : chaque phrase vient du catalogue, de l'affiche ou du site                                           |
| 4   | Formulaire et commande                 | `components/key/key-order-form.tsx`, `lib/actions/key-order.ts`, `lib/key-order/*`, page `/merci`                             |
| 5   | Mesure, pays, mode sans distraction    | Pixel (ViewContent, InitiateCheckout, Conversions API), JSON-LD, règle « Burkina seulement » refaite côté serveur             |
| 6   | Vérification complète et mise en ligne | Tests, essai sur la vraie base (transaction annulée), captures, parcours du pack avant/après                                  |

## Faits sur lesquels la page s'appuie (rien d'autre)

| Affirmation de la page                                 | Source                                                    |
| ------------------------------------------------------ | --------------------------------------------------------- |
| 12 000 F au lieu de 25 000 F, −52 %                    | `keys.ts` (prix lu du catalogue, jamais écrit en dur)     |
| 11 formations en 4 familles, détail de chacune         | `keys.ts` → `contents`                                    |
| Clé USB HP 64 Go, USB 3.0                              | photo de la clé sur l'affiche, `keys.ts`                  |
| Sans internet, à vie, attestation après chaque module  | `keys.ts` → `highlights`, FAQ                             |
| Livraison gratuite, partout au Burkina Faso, 24 à 48 h | FAQ de `keys.ts`, `lib/checkout/reminder-message.ts`      |
| Paiement par Orange Money, Wave ou Moov Money          | FAQ de `keys.ts` (« puis vous nous envoyez votre reçu »)  |
| Témoignage d'Isaac, Ouagadougou                        | `keys.ts` → `testimonial` (vrai, repris de l'ancien site) |
| « +1 000 clients satisfaits »                          | affiche du propriétaire                                   |
| Numéros WhatsApp 75 78 97 37 et 73 77 40 86            | affiche du propriétaire                                   |

## Points à confirmer avec le propriétaire (valeur appliquée en attendant)

| #   | Constat                                                                                                                | Appliqué par défaut                                                                           |
| --- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| D1  | L'affiche dit « 64 GIGA » sur la clé mais **« clé USB de 32 Giga »** dans la ligne PROMO                               | La page dit 64 Go. **Corriger l'affiche** (elle est affichée sur la page)                     |
| D2  | Livres PDF : « plus de 100 » (affiche) contre « plus de 1550 » (texte Facebook)                                        | « Plus de 100 » (vrai dans les deux cas)                                                      |
| D3  | « +1000 clients satisfaits » et « classée meilleure clé de formations complètes » (affiche)                            | Le premier est repris ; le classement n'est pas repris (invérifiable)                         |
| D4  | Le texte Facebook dit « depuis votre téléphone » ; une clé USB se branche sur un ordinateur                            | Page : ordinateur Windows ou Mac ; téléphone avec un adaptateur OTG                           |
| D5  | Le propriétaire n'a pas dit quand on paie                                                                              | Rien à l'envoi ; l'équipe confirme sur WhatsApp, paiement Mobile Money, puis livraison        |
| D6  | Meta vérifie les pages de publicité depuis l'étranger ; une page « Burkina seulement » y répondrait par une erreur 404 | La page s'affiche partout, mais SANS formulaire hors du Burkina (et non indexée)              |
| D7  | E-mail facultatif : un compte exige une adresse                                                                        | Sans e-mail : compte technique `sans-email.<numéro>@reference-informatique.com`, jamais écrit |
| D8  | Lien « Payer en ligne » (paiement par carte ou Mobile Money sur le site) sous le formulaire                            | Conservé (il existe déjà) ; à retirer si le propriétaire ne le veut pas                       |

## Règles non négociables

- Aucun chiffre, avis, garantie, délai ou urgence inventés (ni compte à rebours, ni « stock limité »). Un test le vérifie.
- Prix, contenu, FAQ et témoignage lus dans le catalogue, jamais recopiés dans la page. Un test le vérifie.
- La règle « Burkina Faso seulement » est refaite côté serveur dans l'action (une requête forgée est refusée).
- Rien n'est écrit en base tant que les champs sont faux ; le montant est TOUJOURS calculé par le serveur.
- Un client sans e-mail ne reçoit jamais aucun e-mail (filtre central dans `sendEmail`).
- Ne jamais soumettre le vrai formulaire en test : il crée de vraies commandes. Tester en transaction annulée.
- Ne rien modifier aux pages du pack Windows/Mac (publicité payante) : parcours vérifié avant et après (28/28).

## Contexte commun (à coller en tête de chaque prompt)

```
Projet : site de Référence Informatique (Burkina Faso), dossier C:\reference-informatique\reference-informatique-v2, dépôt refereenceinformatiquebf/reference-informatique, branche master, production https://www.reference-informatique.com (Vercel, déploiement à chaque push).
Pile : Next.js 16 (App Router), React 19, TypeScript strict, Tailwind v4, Prisma 7 + Supabase, Resend, SasPay.
Charte : marine #0B1F3A, bleu #1565C0 ; pages de vente en Plus Jakarta Sans + Inter (classe .pack-type). Français correct, espaces insécables (lib/typography.ts : fr()). Prix via formatPrice().
Pages de vente : mode « sans distraction » (lib/focus.ts : en-tête verrouillé, ni bandeau ni pied de page).
Livrer un compte rendu honnête en français simple : ce qui est vérifié, ce qui ne l'est pas, ce qui reste.
```

## 1. Audit (lecture seule)

```
Objectif : savoir ce que le site fait déjà pour les clés USB avant de rien écrire.
Lire : lib/catalog/keys.ts, lib/actions/order.ts (commande en ligne et par WhatsApp), lib/geo.ts et lib/catalog/index.ts (règle par pays), lib/checkout/reminder-message.ts, lib/focus.ts, lib/catalog/paths.ts, la page du pack (app/pack-activation-windows11et10-et-office365-a-vie/page.tsx), PROMPTS-PAGE-PACK.md.
Rendre : (a) ce qui existe et se réutilise, (b) ce qui manque, (c) les contradictions entre l'affiche, le texte Facebook et la fiche du catalogue.
Critère : aucun fichier modifié.
```

## 2. Architecture et mise en page

```
Objectif : une page d'atterrissage de publicité qui mène à la commande, mobile d'abord.
Ordre : héros (promesse + prix + bouton, visibles SANS défiler) → chiffres → problèmes du client → solution → les 11 formations (4 familles, une phrase « ce que vous saurez faire » chacune) → pourquoi cette clé → ce que contient le colis + témoignage + « à savoir » → étapes de commande → FAQ → formulaire → dernier appel. Barre d'achat collée en bas sur mobile seulement, qui s'efface devant un bouton de commande.
Règles : l'affiche de l'offre est montrée (continuité avec la publicité) ; le héros reste sous 900 px de haut ; aucun débordement à 320 px ; adresse courte /cle-formations-completes (lib/catalog/paths.ts) ; /boutique/<slug> y redirige.
Critères : captures à 320, 390, 768, 1280 ; bouton du héros visible sans défiler à 390×844 et 1280×900 ; aucune erreur de console.
```

## 3. Rédaction

```
Objectif : tous les textes, dans lib/key-order/copy.ts, sans copier le texte Facebook.
Méthode : pour chaque bloc, partir d'une situation vécue (« l'offre d'emploi demande Excel », « le forfait internet qui fond »), puis du bénéfice concret. Vouvoiement, phrases courtes, une idée par phrase.
Interdits : pression inventée, chiffres non fournis, promesses de résultat, noms de concurrents. Un test automatique refuse « plus que N », « stock limité », « garanti », « remboursé », « meilleure ».
Cohérence : après la commande, on écrit « nous vous contactons sur WhatsApp » partout (jamais « appel »).
```

## 4. Formulaire et commande

```
Champs : prénom, nom, numéro WhatsApp (+226 fixe, 8 chiffres, toutes écritures acceptées), ville (liste + « autre ville »), lieu de livraison (quartier et repère), jour voulu (« le plus tôt possible » ou un jour entre demain et +30 jours), nombre de clés (1 à 5, total calculé), e-mail facultatif.
Serveur (lib/actions/key-order.ts), dans cet ordre : champ piège → vérification des champs → pays du visiteur → limites de débit (adresse IP et numéro) → produit → compte → commande → alerte à l'équipe → redirection vers /cle-formations-completes/merci.
Commande : canal WhatsApp, en attente ; renvoi du formulaire = mise à jour de la même commande ; jour voulu écrit en première ligne de la note (affiché dans la fiche de commande de l'administration) ; le numéro saisi devient le numéro de contact du profil.
Critères : essai sur la vraie base dans une transaction annulée (scripts/e2e/key-order.e2e.mts) ; aucun e-mail au client sans adresse.
```

## 5. Mesure, pays, sans distraction

```
Pixel : ViewContent sur la page, InitiateCheckout (navigateur + Conversions API, même identifiant) à la commande, Purchase à la validation du paiement (existant).
Pays : visiteur du Burkina → formulaire ; autre pays → la page, sans formulaire, avec un message, robots noindex (Meta et WhatsApp doivent pouvoir lire la page).
Données structurées : Product (région éligible BF) et FAQPage.
```

## 6. Vérification et mise en ligne

```
tsc, eslint, npm test, npm run build ; essai base (transaction annulée) ; captures réelles à 320/390/768/1280 ; vérification du formulaire sans jamais l'envoyer (erreur de numéro : saisies conservées, curseur au bon champ) ; vue d'un visiteur étranger (en-tête x-vercel-ip-country) ; parcours du pack avant ET après (scripts/audit/parcours-pack.mjs, 28/28) ; push, attente du déploiement, contrôle de la production.
```

## 7. Texte de la publication Facebook (à faire par le propriétaire, prompt prêt)

```
Réécris la publication Facebook de la clé en gardant EXACTEMENT les faits de la page (voir « Faits sur lesquels la page s'appuie ») : 12 000 F au lieu de 25 000 F, clé USB HP 64 Go, 11 formations, sans internet, livraison gratuite au Burkina Faso, WhatsApp +226 75 78 97 37. Une accroche de deux lignes sur une situation vécue, trois bénéfices, un seul appel à l'action « Commander ma clé » vers https://www.reference-informatique.com/cle-formations-completes. Pas de chiffre non fourni (pas de « 1550 livres » tant que le nombre n'est pas confirmé), pas de pression (« dernière chance »).
```
