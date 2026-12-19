# Prompts — Page de vente de la Clé de Formations Complètes (publicité Facebook)

Écrit pour : une session Claude Code qui n'a pas le contexte des échanges précédents.

Demande du propriétaire (19 décembre 2026) : « Une page de destination pour la clé USB VIP, vers laquelle mène « Profiter de l'offre » sur Facebook : description, contenu, aucun élément générique, au niveau des pages de pack. En bas, un formulaire « Commander maintenant » : nom, prénom, ville, lieu de livraison, numéro WhatsApp, jour de livraison voulu, e-mail facultatif. Réservé au Burkina Faso. Excellents prompts de bout en bout, tu exécutes, tu testes, tu améliores. »

Cible : `C:\reference-informatique\reference-informatique-v2`, adresse `/cle-formations-completes`.

## État : tout est exécuté (chantiers 1 à 8)

| #   | Chantier                                                | Résultat                                                                                                                                     |
| --- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Audit : ce que le site sait déjà faire                  | Le produit existe (`lib/catalog/keys.ts`, 12 000 F, 11 modules, Burkina seulement) ; aucune clé n'avait jamais été commandée                 |
| 2   | Architecture et mise en page                            | `app/cle-formations-completes/page.tsx` : héros, chiffres, problèmes, solution, 11 formations, colis, étapes, FAQ, formulaire                |
| 3   | Rédaction                                               | `lib/key-order/copy.ts` : chaque phrase vient du catalogue, de l'affiche ou du site                                                          |
| 4   | Formulaire et commande                                  | `components/key/key-order-form.tsx`, `lib/actions/key-order.ts`, `lib/key-order/*`, page `/merci`                                            |
| 5   | Mesure, pays, mode sans distraction                     | Pixel (ViewContent, InitiateCheckout, Conversions API), JSON-LD, règle « Burkina seulement » refaite côté serveur                            |
| 6   | Vérification complète et mise en ligne                  | Tests, essai sur la vraie base (transaction annulée), captures, parcours du pack avant/après                                                 |
| 7   | Livraison / expédition et paiement                      | Ouagadougou : livraison, paiement à la livraison OU en ligne ; autres villes : expédition, paiement en ligne obligatoire (SasPay)            |
| 8   | Mode test du propriétaire et liens directs hors Burkina | Mode test (administrateur) pour essayer le vrai parcours depuis l'étranger ; fiche de chaque clé lisible par son lien partout, sans commande |

## Faits sur lesquels la page s'appuie (rien d'autre)

| Affirmation de la page                                         | Source                                                                   |
| -------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 12 000 F au lieu de 25 000 F, −52 %                            | `keys.ts` (prix lu du catalogue, jamais écrit en dur)                    |
| 11 formations en 4 familles, détail de chacune                 | `keys.ts` → `contents`                                                   |
| Clé USB HP 64 Go, USB 3.0                                      | photo de la clé sur l'affiche, `keys.ts`                                 |
| Sans internet, à vie, attestation après chaque module          | `keys.ts` → `highlights`, FAQ                                            |
| Livraison gratuite à Ouagadougou, 24 à 48 h après confirmation | propriétaire (19 déc.) + FAQ de `keys.ts`                                |
| Autres villes : expédition gratuite après paiement en ligne    | propriétaire (19 déc.) — AUCUN délai promis (donné sur WhatsApp)         |
| Paiement à la livraison : Ouagadougou seulement                | propriétaire (19 déc.)                                                   |
| Paiement en ligne : Mobile Money ou carte (SasPay)             | intégration existante (`lib/checkout/pay.ts`)                            |
| 100 livres PDF                                                 | propriétaire (19 déc.) — « 100 », jamais « plus de 100 »                 |
| Clé de 64 Go                                                   | propriétaire (19 déc.) — l'affiche dit « 32 Giga » : erreur de l'affiche |
| « Plus de 1 700 clients satisfaits »                           | propriétaire (19 déc.), affiché « 1 700+ »                               |
| Témoignage d'Isaac, Ouagadougou                                | `keys.ts` → `testimonial` (vrai, repris de l'ancien site)                |
| Numéros WhatsApp 75 78 97 37 et 73 77 40 86                    | affiche du propriétaire                                                  |

## Décisions du propriétaire (19 décembre 2026) et points encore ouverts

| #   | Constat                                                                                             | Décision / valeur appliquée                                                                                                                                                                                         |
| --- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | L'affiche dit « 64 GIGA » sur la clé mais « clé USB de 32 Giga » dans la ligne PROMO                | **Clé de 64 Go.** La page dit 64 Go. L'affiche (image) reste à corriger par le propriétaire : elle est affichée sur la page                                                                                         |
| D2  | Livres PDF : « plus de 100 » (affiche) contre « plus de 1550 » (texte Facebook)                     | **Exactement 100 livres** : « 100 livres PDF », jamais « plus de 100 » (un test le vérifie)                                                                                                                         |
| D3  | « +1000 clients satisfaits » (affiche), « classée meilleure » (affiche)                             | **« Plus de 1 700 clients satisfaits »** (affiché « 1 700+ ») ; le classement « meilleure » n'est pas repris (invérifiable)                                                                                         |
| D4  | Le texte Facebook dit « depuis votre téléphone »                                                    | **Aucune mention du téléphone ni d'OTG** sur la page (un test le vérifie)                                                                                                                                           |
| D5  | Quand paie-t-on ?                                                                                   | **Ouagadougou** : livraison, au choix paiement à la livraison ou en ligne. **Autre ville** : expédition, paiement en ligne obligatoire                                                                              |
| D6  | Meta vérifie les pages de publicité depuis l'étranger ; une page « Burkina seulement » y ferait 404 | La page s'affiche partout, mais SANS formulaire hors du Burkina (et non indexée)                                                                                                                                    |
| D7  | E-mail facultatif : un compte exige une adresse                                                     | Sans e-mail : compte technique `sans-email.<numéro>@reference-informatique.com`, jamais écrit. **Mais obligatoire pour payer en ligne** (SasPay refuse un paiement sans e-mail)                                     |
| D8  | Lien « Payer en ligne » sous le formulaire                                                          | **Retiré** : le paiement en ligne est intégré au formulaire                                                                                                                                                         |
| D9  | Alerte à l'équipe à chaque paiement                                                                 | Déjà en place : paiement confirmé → e-mail « paiement reçu » à l'équipe (avec ville, mode et jour voulu de la clé)                                                                                                  |
| D10 | Le propriétaire n'est pas au Burkina et doit pouvoir essayer le vrai parcours                       | **Mode test** : page /admin/mode-test (administrateur vérifié par double authentification) → vu comme au Burkina pendant 12 h ; commandes marquées « Commande d'essai », aucun événement Meta                       |
| D11 | Hors Burkina, les clés restent cachées de la boutique, mais un lien direct doit ouvrir la page      | Boutique, accueil, espace client et sitemap : filtrés. Fiche de chaque clé : ouverte par son lien, avec « Cette offre est réservée au Burkina Faso », sans commande, noindex. /commande/<clé> renvoie vers la fiche |

Encore ouverts (à décider par le propriétaire) :

- **Délai et coût de l'expédition hors Ouagadougou** : non donnés. La page dit « expédition gratuite » (comme sur l'affiche) et « nous vous indiquons le délai sur WhatsApp ». Aucun délai n'est promis.
- **Affiche** : corriger « 32 Giga » en « 64 Go » (image `public/produits/cles/cle-formations-completes.jpg`, ne pas la modifier sans son accord).
- **Autres textes du site** (CGV, FAQ générale, e-mails, fiche du catalogue `keys.ts`) disent encore « 24 à 48 h partout » : à aligner avec la règle livraison / expédition si le propriétaire confirme.
- **Essai réel** : une commande d'essai à Ouagadougou (livraison) et un paiement en ligne réel n'ont pas été faits par l'équipe de développement ; à faire depuis un téléphone au Burkina, puis « Annuler la commande » dans l'administration.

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
Champs : prénom, nom, numéro WhatsApp (+226 fixe, 8 chiffres, toutes écritures acceptées), ville (liste + « autre ville »), lieu de livraison (quartier et repère), jour voulu (« le plus tôt possible » ou un jour entre demain et +30 jours), nombre de clés (1 à 5, total calculé), e-mail (facultatif, obligatoire pour payer en ligne).
Serveur (lib/actions/key-order.ts), dans cet ordre : champ piège → vérification des champs → pays du visiteur → limites de débit (adresse IP et numéro) → produit → compte → commande → alerte à l'équipe → livraison + paiement à la livraison : redirection vers /cle-formations-completes/merci ; paiement en ligne : ouverture de la page SasPay (lib/checkout/pay.ts, openOnlinePayment), retour sur /commande/retour.
Commande : paiement à la livraison = canal WhatsApp ("Valider" dans l'administration après encaissement) ; paiement en ligne = canal boutique SasPay ; renvoi du formulaire = mise à jour de la même commande ; jour voulu écrit en première ligne de la note (affiché dans la fiche de commande de l'administration) ; le numéro saisi devient le numéro de contact du profil.
Critères : essai sur la vraie base dans une transaction annulée (scripts/e2e/key-order.e2e.mts) ; aucun e-mail au client sans adresse.
```

## 4 bis. Livraison, expédition et paiement en ligne (chantier 7)

```
Règle du propriétaire : ville = Ouagadougou → LIVRAISON (gratuite), le client choisit « payer à la livraison » ou « payer maintenant en ligne ». Toute autre ville → EXPÉDITION (gratuite), le client DOIT payer en ligne ; on ne propose jamais le paiement à la livraison hors Ouagadougou. À chaque paiement en ligne confirmé, l'équipe reçoit un e-mail.
Règles pures : lib/key-order/rules.ts (isOuagadougou tolère accents, casse, « ouaga » ; decidePayment impose « en ligne » hors Ouagadougou même si le formulaire dit autre chose ; notes « Livraison souhaitée » et « Mode »).
Formulaire : components/key/key-order-form.tsx — choix de paiement visible seulement à Ouagadougou ; hors Ouagadougou, encadré d'expédition + champ caché pay=online ; e-mail obligatoire (et libellé « pour le reçu de paiement ») dès que le paiement est en ligne ; total « à payer maintenant » ou « à payer à la livraison » ; bouton « Payer N F CFA en ligne ».
Serveur : lib/actions/key-order.ts → saveKeyOrder (canal et prestataire selon le mode ; la même commande en attente est mise à jour si le client change d'avis, et l'ancienne session SasPay est annulée) → openOnlinePayment → redirection vers la page de paiement ; paiement déjà fait → /commande/retour?order=…&deja=1.
Alerte équipe : création (« WhatsApp » ou « Boutique » + note de livraison) puis, au paiement confirmé, l'e-mail « paiement reçu » (lib/orders.ts, notifyPaymentConfirmed) avec ville, mode et jour voulu.
Retour de paiement : app/commande/retour — hors Ouagadougou : « votre clé est expédiée gratuitement : nous vous contactons pour convenir de l'expédition ».
Interdits : promettre un délai d'expédition, proposer le paiement à la livraison hors Ouagadougou, lire le montant dans le formulaire.
Critères : npm test (règles, action, relance), scripts/e2e/key-order.e2e.mts (18 contrôles, transaction annulée), Playwright : ville → choix du paiement / encadré d'expédition, libellé du bouton et de l'e-mail, total pour 2 clés, erreur serveur sans création de commande, aucune erreur de console. NE JAMAIS envoyer un formulaire valide en test.
```

## 4 ter. Mode test et liens directs (chantier 8)

```
Besoin : le propriétaire n'est pas au Burkina mais doit essayer le vrai parcours (formulaire, paiement SasPay, e-mails) ; et hors Burkina, une clé n'apparaît pas dans la boutique mais son lien direct doit s'ouvrir.
Mode test : lib/auth/test-country.ts (décision pure : le cookie ri_test_burkina=1 ne compte QUE pour un administrateur vérifié), lib/geo.ts (getVisitorCountry l'applique ; isOwnerTestMode), lib/actions/admin/test-mode.ts (activer : requireAdmin, cookie 12 h, journal d'audit), lib/actions/test-mode.ts (arrêter : aucun droit requis), app/admin/mode-test/page.tsx, components/marketing/test-mode-banner.tsx (rappel visible seulement si cookie ET administrateur connecté ; le layout reste statique).
Commandes d'essai : la note porte « Commande d'essai (mode test du propriétaire). » (visible dans la fiche de commande et les e-mails à l'équipe) ; aucun InitiateCheckout/Purchase envoyé à Meta (action, lib/orders.ts, page de retour). Elles restent de vraies commandes : à annuler ensuite.
Liens directs : app/boutique/[slug]/page.tsx lit le produit SANS filtre de pays (getProduct), calcule canOrder = isProductAvailable, remplace le bouton par le message « réservée au Burkina Faso » et met noindex ; app/commande/[slug]/page.tsx renvoie vers la fiche au lieu d'une 404. Les listes (boutique, accueil, espace client, produits associés, sitemap) restent filtrées.
Interdits : honorer le cookie sans session administrateur vérifiée ; lire la session dans le layout (rendrait tout le site dynamique) ; ouvrir la commande hors Burkina.
Critères : npm test (tests/test-mode.test.ts), Playwright avec l'en-tête x-vercel-ip-country (FR : fiche des 4 clés en 200 sans commande, /commande/<clé> redirigé, boutique sans clé ; BF : commande possible ; cookie seul : rien), /admin/mode-test renvoie vers la connexion pour un visiteur. Le cas « administrateur + cookie » ne se teste qu'avec une vraie session : à essayer une fois par le propriétaire.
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
Réécris la publication Facebook de la clé en gardant EXACTEMENT les faits de la page (voir « Faits sur lesquels la page s'appuie ») : 12 000 F au lieu de 25 000 F, clé USB HP 64 Go, 11 formations, sans internet, livraison gratuite à Ouagadougou et expédition gratuite ailleurs au Burkina Faso, WhatsApp +226 75 78 97 37. Une accroche de deux lignes sur une situation vécue, trois bénéfices, un seul appel à l'action « Commander ma clé » vers https://www.reference-informatique.com/cle-formations-completes. Faits ajoutés : 100 livres PDF, plus de 1 700 clients satisfaits ; livraison gratuite à Ouagadougou (paiement à la livraison ou en ligne), expédition gratuite ailleurs après paiement en ligne. Pas de chiffre non fourni (pas de « 1550 livres »), pas de délai d'expédition, pas de pression (« dernière chance »).
```
