# Espace assistant professionnel : tableau de bord, licences et codes, commission

Suite de `PROMPTS-CLIENTS-WHATSAPP.md`. Demande du propriétaire (2026-12-10) pour **Référence
Informatique uniquement** : donner à son mini-administrateur (Alex KABORE, rôle `ASSISTANT`) une page
professionnelle et sérieuse où il voit ses chiffres, distribue des licences et des codes aux clients, et
suit sa commission de **40 %** ; donner au propriétaire la maîtrise complète de tout cela.

Branche `clients-whatsapp` (déjà en cours), fusion dans `master` après la recette complète. Les packs en
publicité payante (`/pack-activation-*`, `/commande/<slug>`) ne se modifient pas.

## Décisions (à ne pas défaire sans accord)

| #   | Décision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D13 | Le tableau de bord de l'assistant ne montre que **ses** chiffres : commandes manuelles payées + montants de ses fiches WhatsApp. Jamais les ventes de la boutique ni d'un autre assistant. « Payées après relance » est un indicateur, **jamais** ajouté au chiffre d'affaires (double comptage).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| D14 | **Commission** : taux par assistant en points de base (40 % = 4000), avec historique et date d'effet ; seul le propriétaire le fixe ; un changement de taux ne réécrit jamais le passé. Alex : 40 % depuis le 2026-01-01 (tout ce qu'il enregistre).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| D15 | Base de commission = son chiffre d'affaires (D13), brut en F CFA, daté du **paiement** (commande) ou de la **date de paiement saisie** (fiche). Arrondi **par ligne** (un relevé s'additionne exactement). Une commande remboursée sort de la base ; une fiche archivée aussi. Les commandes en attente = « commission à venir ».                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| D16 | **Versements** : enregistrés par le propriétaire seul (montant, date, mode, note), annulables avec motif (jamais supprimés), journal d'audit. L'assistant voit : gagné, versé, **reste à verser**. Rien n'est versé automatiquement.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| D17 | **Relevé mensuel PDF** (lignes détaillées, totaux, versements) : téléchargeable par l'assistant (le sien) et par le propriétaire (de chacun). Même charte que les reçus.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| D18 | **Stock « Licences et codes »** : trois types (code d'activation à 4 chiffres, licence en ligne, licence hors ligne) ; valeur unique par type ; statuts disponible / envoyé / retiré. Le tirage est **atomique** (`FOR UPDATE SKIP LOCKED`) : jamais deux clients avec la même valeur, même en cas de double clic.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| D19 | Chaque envoi est attribué : assistant, client (nom, téléphone, fiche WhatsApp liée), date. L'assistant ne voit que SES envois ; le propriétaire voit tout. Les valeurs sont **masquées** dans les listes du propriétaire (bouton « afficher »), jamais écrites en clair dans un historique, un journal ou une adresse.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| D20 | **Import** : texte collé (une valeur par ligne, format reconnu et validé, doublons ignorés, rapport clair) et script local depuis les PDF des lots, avec contrôle optionnel (lecture seule) auprès d'Expert du Numérique. Premier lot : un « lot mixte » complet, **50 codes + 50 licences en ligne + 50 hors ligne**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| D21 | Le message au client part sur **WhatsApp** (canal habituel), pas par e-mail : les fournisseurs d'e-mail ont déjà suspendu ce site pour des formulations « licence » ; le texte reprend ceux des PDF (site d'activation, connexion requise, 1 appareil) sans rien promettre de plus.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| D22 | Alerte de stock bas : 10 ou moins par type (accueil de l'assistant, page du propriétaire). Le propriétaire peut remettre en stock un envoi (avec motif) ou retirer une valeur défectueuse.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| D23 | Migration additive appliquée en production AVANT le déploiement ; RLS activée sans politique, droits retirés à `anon`/`authenticated`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| D24 | « Voir comme » (2026-12-10) : le propriétaire ouvre l'espace d'un assistant tel qu'il le voit, EN LECTURE SEULE. Cookie `ri_voir_comme` (httpOnly, 2 h) = simple préférence, sans droit seul ; honoré seulement pour un administrateur à double authentification validée, cible = assistant (`lib/auth/assistant-view.ts`, pure et testée). Seules les PAGES utilisent `requireAssistantView` ; les ACTIONS gardent `requireAssistant` strict (un administrateur en aperçu y est refusé). Contenu verrouillé par `<fieldset disabled>`. Ouverture journalisée (`assistant.preview`).                                                                                                                                                                                                                      |
| D25 | Ajout de licences par le propriétaire : formulaire de collage avec APERÇU EN DIRECT (nombre par type, doublons, éléments non reconnus, liste dépliable) avant le clic, car le texte copié d'un PDF peut contenir un nombre à 4 chiffres qui n'est pas un code (ex. une année). Le stock est COMMUN à tous les assistants (distribué dans l'ordre d'ajout).                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| D26 | Distribution de licences SIMPLIFIÉE (2026-12-10) : l'assistant choisit le type, clique, et la valeur s'affiche en grand avec « Copier » ; AUCUNE coordonnée de client n'est demandée (il la donne lui-même). Lier à une de ses fiches ou à un nom est facultatif et replié. Un nom d'un seul caractère reste refusé ; la valeur est toujours attribuée à l'assistant qui la prend (suivi du stock).                                                                                                                                                                                                                                                                                                                                                                                                       |
| D27 | Fiche client WhatsApp : l'assistant la MODIFIE ou l'ARCHIVE pendant 24 h après l'enregistrement, pas au-delà (règle pure `canEditClient`, appliquée dans `updateClient` et `setArchived`, et à l'écran) ; le propriétaire corrige toujours. Noter un contact, envoyer un e-mail ou un reçu ne sont pas des modifications. Formulaire : pays PUIS numéro (champ dédié `PhoneField`, le champ partagé du pack n'est pas touché), date du jour par défaut et modifiable, note facultative.                                                                                                                                                                                                                                                                                                                   |
| D28 | Commandes à relancer (2026-12-10) : l'assistant ne voit que celles créées à partir du 10 décembre 2026 (`FOLLOW_UP_VISIBLE_FROM`, appliqué à la liste, au menu et à toutes les actions) ; chaque commande en ligne est VÉRIFIÉE auprès de SasPay avant d'être montrée (payée → retirée ; vérification impossible → non montrée, jamais « pas payé » sur une simple erreur). « Le client a payé » (action `markClientPaidAction`, seule dans `payment.ts`) : SasPay d'abord, session ouverte annulée, motif obligatoire, historique et audit ; JAMAIS sur une commande créée par l'assistant lui-même (le propriétaire la valide : sa commission en dépend). Le rapport e-mail 9 h / 13 h / 19 h va aux assistants (sans e-mail client, lien vers leur espace) ; sans assistant, il reste au propriétaire. |

## Étapes et prompts

Chaque étape : implémenter, **tester**, corriger, commiter. Contrôles de fond : `npx tsc --noEmit`,
`npm run lint`, `npm test`, scripts de bout en bout (transaction annulée).

### Étape 9 — Tableau de bord (fait)

> `/assistant` : chiffre d'affaires par période avec tendance, graphique empilé, progression des relances du
> jour, activité, dernières ventes ; le propriétaire voit le même écran en lecture seule.

### Étape 10 — Base de données : stock et commission

> Migration `20261210120000_stock_et_commission` : types `StockKind` et `StockStatus`, tables
> `assistant_stock_items` (valeur unique par type, lot, statut, envoi : assistant, client, fiche WhatsApp liée,
> retrait), `assistant_commission_rates` (assistant, points de base, date d'effet unique) et
> `assistant_commission_payouts` (montant, date, mode, note, annulation avec motif). RLS sans politique.

**Test :** dry-run dans une transaction annulée, puis application ; requête de contrôle ; site toujours en ligne.

### Étape 11 — Stock : règles, tirage atomique, import

> `lib/stock/` : reconnaissance et validation des trois formats, import (doublons, rapport), messages WhatsApp
> par type, seuils ; tirage atomique ; remise en stock et retrait par le propriétaire ; historique.

**Test :** formats valides/invalides, doublons, message sans clé superflue, tirage séquentiel sans doublon,
cloisonnement entre assistants, rien d'un autre assistant ; bout en bout sur la vraie base (transaction annulée).

### Étape 12 — Import du premier lot

> Script local `scripts/stock/import-lot.mts` : lit les 3 PDF d'un lot mixte, valide, **vérifie en lecture
> seule** chez Expert du Numérique que les 150 valeurs existent et sont inutilisées, puis importe (`--apply`).

**Test :** à blanc d'abord (comptes, formats, doublons), contrôle EDN, import, relecture (50 / 50 / 50).

### Étape 13 — Commission : calculs, relevé, versements

> `lib/assistant/commission.ts` (pur) : taux à une date, commission par ligne, relevé mensuel, versé, reste à
> verser, à venir ; chargeurs ; PDF du relevé ; actions du propriétaire (taux, versement, annulation).

**Test :** arrondis, changement de taux, remboursement, mois vides, solde négatif, somme du relevé = tableau de
bord ; bout en bout sur la vraie base ; PDF valide.

### Étape 14 — Espace de l'assistant

> Menu en quatre blocs (Pilotage, Ventes, Clients WhatsApp, Licences et codes) ; `/assistant/commission`,
> `/assistant/licences` ; panneau « Licences et codes » dans la fiche client ; tuiles de commission sur
> l'accueil ; alertes de stock.

**Test :** fixtures 320/390/1440, aucun débordement, aucune page d'erreur, aucun `/admin`.

### Étape 15 — Vue du propriétaire

> `/admin/licences-assistant` (stock, import, envois, remise en stock, retrait, export) ; `/admin/equipe/[id]`
> en onglets (tableau de bord, commission, licences distribuées) avec taux, versements et relevé.

**Test :** captures, actions refusées à un non-administrateur, journal d'audit.

### Étape 16 — Recette et mise en ligne

> Tous les tests, build, audits (parcours des packs 28/28, liens, accessibilité), migration appliquée,
> import du lot, taux d'Alex à 40 %, fusion dans `master`, push, vérification de la production, mémoire.

## Cases

- [x] 9 Tableau de bord
- [x] 10 Base de données (migration 20261210120000 appliquée en production le 2026-12-10)
- [x] 11 Stock
- [x] 12 Import du premier lot (lot 3 importé le 2026-12-10 : 50 codes, 50 licences en ligne, 50 hors ligne ; contrôle EDN : lot neuf)
- [x] 13 Commission (taux 40 % avec historique, relevé mensuel PDF, versements ; taux de 40 % d’Alex enregistré en production le 2026-12-10)
- [x] 14 Espace de l'assistant (Ma commission, Distribuer licences et codes, panneau sur la fiche client, alerte de stock bas)
- [x] 15 Vue du propriétaire (Licences et codes, commission par assistant, versements, carte Équipe et tableau de bord)
- [x] 16 Recette et mise en ligne (master déployé le 2026-12-10 ; packs 28/28, liens 50/50, accessibilité 10/10 ; taux 40 % d’Alex enregistré)
