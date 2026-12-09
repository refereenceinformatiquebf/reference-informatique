# Attestations de participation, reçus de paiement, assistant (mini-admin)

Demande du propriétaire (2026-12-09), pour **Référence Informatique uniquement**
(Expert du Numérique sert de modèle pour les attestations, rien n'y est modifié).

Trois livrables, de bout en bout, testés :

1. **Attestations de participation** aux formations (Word, Excel, PowerPoint,
   intelligence artificielle, etc.) : création par l'administration, PDF avec QR
   code, page publique de vérification, envoi par e-mail, téléchargement par le
   client dans son espace.
2. **Reçus de paiement** (le propriétaire dit « récits » : ce sont des reçus,
   proches d'une facture) : pour tout client qui en demande un.
3. **Assistant** (mini-administrateur) : voit uniquement les commandes à relancer
   depuis au moins 1 h, crée des commandes manuelles sans rien notifier au
   propriétaire, qui voit en retour ce que l'assistant a créé.

Branche `attestations-recus-assistant`, fusion dans `master` seulement après
vérification complète (étape 9) : le site vend en publicité payante (packs
Windows et Mac), `/pack-activation-*` et `/commande/<slug>` ne se modifient pas.

## Décisions (à ne pas défaire sans accord)

| #   | Décision                                                                                                                                                                                                                                                                                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Les QR, liens, PDF et e-mails utilisent TOUJOURS `https://www.reference-informatique.com` (`PUBLIC_BASE_URL`), jamais `SITE.url` (localhost en dev) : un QR imprimé doit rester valable.                                                                                                                                                                      |
| D2  | Code d'attestation `RI-AAAA-XXXXXX`, 6 caractères tirés avec `crypto.randomInt` dans un alphabet sans 0/O/1/I/L : jamais séquentiel (pas d'énumération). La page publique montre le nom, la formation, les dates, jamais l'e-mail ni le téléphone. Une attestation se **révoque** (page « non valide », PDF 410), réversible.                                 |
| D3  | Signature : « La Direction · Référence Informatique », jamais un nom de personne (même règle qu'Expert du Numérique). Un cachet ou une signature scannés pourront remplacer la ligne plus tard.                                                                                                                                                               |
| D4  | Reçu : uniquement pour une commande **payée** (jamais en attente, échouée, annulée, remboursée). Numéro séquentiel `REC-AAAA-NNNNNN` attribué à la première émission (séquence Postgres, atomique), puis stable. Ce n'est pas une facture fiscale : les mentions légales (RCCM, IFU) n'y figurent que si elles sont saisies dans Paramètres.                  |
| D5  | Accès au reçu : le client connecté propriétaire de la commande, le porteur du lien personnel de suivi, l'administrateur. Personne d'autre.                                                                                                                                                                                                                    |
| D6  | Assistant = rôle `ASSISTANT`, espace séparé `/assistant` (jamais une page `/admin` entrouverte). Contrôle côté serveur à chaque action, plus le proxy. Un assistant qui ouvre `/admin` est renvoyé vers `/assistant`.                                                                                                                                         |
| D7  | « À relancer » = commande EN_ATTENTE ou ECHOUE, créée depuis **au moins 1 h** et au plus **14 jours**, dont le client n'a pas déjà payé ce produit par une autre commande. Triée : jamais relancées d'abord.                                                                                                                                                  |
| D8  | L'assistant ne peut NI valider un paiement, NI rembourser, NI annuler, NI modifier une commande, NI voir les ventes payées, les clients, les e-mails, les licences, les paramètres, les statistiques. Valider un paiement donne un accès (donc une licence à coût réel) : c'est le propriétaire qui contrôle l'argent reçu.                                   |
| D9  | Commande manuelle de l'assistant : toujours « en attente de paiement ». **Aucune alerte au propriétaire**, absente du rapport 9h/13h/19h, aucun e-mail au client à la création (comme une commande manuelle de l'administrateur non payée). Le propriétaire la voit dans `/admin/equipe`, le tableau de bord et la liste des commandes (« par <assistant> »). |
| D10 | Suivi des relances : bouton « J'ai relancé » = événement `RELANCE` dans l'historique de la commande (acteur = e-mail de l'assistant). Évite que deux personnes relancent le même client ; compté pour le propriétaire.                                                                                                                                        |
| D11 | Toute modification de base est une migration additive (type, colonnes nullables, tables avec RLS sans politique). Appliquée en production AVANT le déploiement du code ; l'ancien code l'ignore sans dommage.                                                                                                                                                 |

## Étapes et prompts

Chaque étape : implémenter, **tester** (prompt de test), corriger, commiter.
Contrôles de fond après chaque étape : `npx tsc --noEmit`, `npm run lint`, `npm test`.

### Étape 1 — Base de données

> Écris la migration `20261209000000_attestations_recus_assistant` et le schéma Prisma :
> valeur `ASSISTANT` du type `Role` ; `orders.created_by_id` (UUID nul, clé étrangère
> `profiles`, `ON DELETE SET NULL`, index) ; `orders.receipt_number` (texte unique nul) et
> la séquence `receipt_number_seq` ; type `AttestationStatus` et table `attestations`
> (code unique, `profile_id`/`product_id` nuls, nom, e-mail, formation, durée, points
> abordés, dates, statut, révocation, envoi, auteur) ; RLS activée sans politique et
> droits retirés à `anon`/`authenticated`.

**Test :** `prisma validate`, `prisma generate`, `tsc`; après application, requête de
contrôle (colonnes, type, table, séquence) ; le site actuel continue de répondre.

### Étape 2 — Attestations : domaine et PDF

> Installe `pdf-lib` et `qrcode`. Crée `lib/attestations/` : code (génération, saisie
> tolérante « N° RI 2026 k7m3qx »), dates calendaires sans décalage de fuseau, schémas
> Zod, PDF A4 paysage (cadre marine/bleu, nom, formation, période, durée, points abordés,
> sceau, QR vectoriel, code, mention légale, signature de la Direction), texte compatible
> police standard (caractères hors WinAnsi retirés, jamais d'erreur 500).

**Test :** codes uniques et bien formés sur 10 000 tirages ; saisie tolérante ;
`PDF` valide (en-tête `%PDF`, 1 page, A4 paysage) pour noms longs, accentués, arabes,
sans points abordés, avec 8 points ; aperçu visuel du PDF rendu en image et regardé.

### Étape 3 — Attestations : vérification publique

> Crée `/verification` (saisie du code) et `/verification/[code]` (valide, révoquée,
> introuvable), `/api/attestations/[code]/pdf` et `/qr`. Aucune donnée personnelle hors
> nom, formation, dates. `noindex`. Lien « Vérifier une attestation » dans le pied de page.

**Test :** code inconnu → 404 propre ; révoquée → 410 ; en-têtes ; aucune fuite d'e-mail ;
les audits de liens, débordement et accessibilité couvrent ces pages.

### Étape 4 — Attestations : administration

> Page `/admin/attestations` (liste, recherche, filtre de statut, pagination), création
> d'une attestation (client existant ou saisie libre, formation du catalogue préremplissant
> durée et points abordés), création **en lot** pour tous les acheteurs payés d'une
> formation (aperçu, cases à cocher, jamais de doublon), détail (aperçu PDF, copier le
> lien, envoyer par e-mail avec le PDF, révoquer/rétablir). Journal d'audit. Entrée de menu.

**Test :** schémas, anti-doublon du lot, e-mail à pièce jointe (gabarit rendu, jamais
d'envoi réel en local), actions refusées à un non-administrateur.

### Étape 5 — Attestations : espace client

> Onglet « Attestations » de l'espace client (visible s'il y en a), téléchargement du
> PDF et lien de partage. Une attestation est rattachée au profil ou à l'e-mail du client.

**Test :** un client ne voit que les siennes ; révoquée = masquée ; fixture visuelle.

### Étape 6 — Reçus de paiement

> Crée `lib/receipts/` (modèle pur construit depuis la commande, numéro, PDF A4 portrait
> : identité de l'entreprise, client, désignation, quantité, prix, total, mode et date de
> paiement, référence, mentions légales conditionnelles). Routes `/api/recu/[id]` (client
> propriétaire ou administrateur) et `/api/recu/suivi/[token]` (lien personnel). Boutons :
> fiche commande admin (télécharger, envoyer par e-mail), onglet Commandes de l'espace
> client, page de suivi.

**Test :** refus pour commande non payée/remboursée/inconnue ; numéro stable au 2e appel
(même numéro) ; deux appels simultanés = un seul numéro ; mentions conditionnelles ;
PDF valide ; accès croisés refusés (client A ne lit pas le reçu du client B).

### Étape 7 — Assistant : accès et espace

> Rôle `ASSISTANT` : `requireAssistant`, décision d'accès pure et testée (rôle × chemin),
> proxy, redirection de `/admin` vers `/assistant`, destination de connexion. Espace
> `/assistant` (coque réutilisée, menu réduit) : « À relancer » (nom, téléphone, produit,
> montant, ancienneté, relancé par/il y a, bouton WhatsApp avec le message complet,
> « J'ai relancé », relance par e-mail si pas de téléphone), « Nouvelle commande »,
> « Mes commandes ». Aucune donnée hors périmètre.

**Test :** matrice d'accès (assistant, administrateur, client, anonyme × /admin,
/assistant, /espace-client, API) ; requête « à relancer » (bornes 1 h / 14 j, statuts,
doublon payé ailleurs) ; l'assistant ne reçoit jamais de champ interdit ; fixture visuelle
320/390/1440.

### Étape 8 — Assistant : commande manuelle silencieuse et vue du propriétaire

> Extrais la création de commande manuelle en une fonction partagée (administrateur et
> assistant) ; `created_by_id` renseigné ; pour l'assistant : en attente uniquement,
> `adminDigestSentAt` posé (hors rapport 9h/13h/19h), aucune alerte, aucun e-mail.
> Écran `/admin/equipe` (ajouter/retirer un assistant par e-mail avec motif ; par
> assistant : commandes créées total/aujourd'hui/7 j/30 j, payées/en attente, montant,
> relances), carte « Équipe » du tableau de bord, mention « par <assistant> » dans les
> commandes.

**Test :** aucune alerte ni e-mail déclenchés ; digest exclu ; compteurs exacts ;
scripts de bout en bout dans une transaction annulée (aucune trace en base).

### Étape 9 — Recette complète et déploiement

> Rejouer tous les audits (parcours des packs 28/28, liens, accessibilité, débordement,
> console), tests, build ; scripts de bout en bout ; appliquer la migration en production ;
> fusionner dans `master`, pousser, vérifier la production, mettre à jour la mémoire.

## Cases

- [x] 1 Base de données
- [x] 2 Attestations : domaine et PDF
- [x] 3 Attestations : vérification publique
- [x] 4 Attestations : administration
- [x] 5 Attestations : espace client
- [x] 6 Reçus de paiement
- [x] 7 Assistant : accès et espace
- [x] 8 Assistant : commande silencieuse et vue propriétaire
- [x] 9 Recette et déploiement

## Bilan de la recette (2026-12-09)

- **Contrôles de fond** : `tsc`, `eslint`, 311 tests, `npm run build` : verts.
- **Bout en bout contre la vraie base** (transactions annulées, aucune trace) : attestations 16, reçus 13, assistant 20, équipe 9, soit 58 contrôles.
- **Audits** : parcours des deux packs en publicité 28/28 (identique à avant), liens 50/50, accessibilité 10/10, débordement 75/75, vérification d'attestation 30/30, espace client 25/25, tableau de bord 13/13, console 44/44, nouvelles pages (320/390/1440) sans erreur ni débordement.
- **Défauts trouvés et corrigés pendant la recette** : l'aperçu PDF de l'administration était bloqué par `X-Frame-Options: DENY` (autorisé pour cette seule route, même site) ; `object-src 'none'` empêchait le lecteur PDF de Chrome (retiré des routes PDF) ; le logo des PDF est maintenant embarqué dans les fonctions ; « du 1 septembre » corrigé en « 1er septembre » ; commande manuelle : le compte n'est plus créé avant la validation du produit.
- **Décisions à confirmer par le propriétaire** : la fenêtre « à relancer » (1 h à 14 jours), l'assistant qui ne valide jamais un paiement, l'absence d'e-mail au client à la création d'une commande manuelle d'assistant, le libellé d'adresse « Activité exercée principalement en ligne ».
- **Limites** : les pages d'administration et d'assistant réelles n'ont pas été vues connectées (la connexion locale est refusée par le système) : elles sont vérifiées par fixtures, tests, actions contrôlées et scripts de bout en bout ; à parcourir une fois en ligne avec un vrai compte assistant.
