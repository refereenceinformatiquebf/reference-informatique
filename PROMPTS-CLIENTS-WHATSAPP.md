# Base « Clients WhatsApp » (assistant + administration)

Demande du propriétaire (2026-12-09), pour **Référence Informatique uniquement**.

L'assistant (mini-administrateur, rôle `ASSISTANT`, il travaille dans l'entreprise) guide des
clients sur WhatsApp pour activer leur Windows. Il doit pouvoir les **enregistrer** (nom, prénom,
téléphone, e-mail, nom du service payé…), et le propriétaire doit **tout voir et tout suivre**
dans l'administration principale : qui a enregistré quoi, quand, combien, quels e-mails et quels
reçus sont partis. Chaque fiche a des boutons pour **contacter** le client et affiche tous les
détails. On peut faire un **reçu** (le propriétaire dit « récit ») à ces clients, et on en profite
pour **présenter nos autres services** dans les e-mails.

> Une première version a été faite par erreur dans Expert du Numérique, pour des partenaires
> extérieurs. Ce n'était pas le besoin : elle reste inerte là-bas (la table n'y existe pas).
> Tout ce document concerne Référence Informatique.

Branche `clients-whatsapp`, fusion dans `master` seulement après vérification complète
(étape 8). Le site vend en publicité payante (packs Windows et Mac) : `/pack-activation-*`,
`/commande/<slug>` et leurs composants ne se modifient pas.

## Décisions (à ne pas défaire sans accord)

| #   | Décision                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Les clients WhatsApp ne sont PAS des commandes de la boutique : table à part (`whatsapp_clients`), aucune licence consommée, aucun accès créé, aucune alerte de commande.                                                                                                                                                                                                                                            |
| D2  | L'assistant voit, crée et corrige **ses** fiches seulement (jamais celles d'un autre assistant, jamais l'administration). L'administrateur voit toutes les fiches et peut aussi en enregistrer. Le serveur revérifie le rôle et la propriété à CHAQUE action (masquer un lien ne protège rien).                                                                                                                      |
| D3  | Champs : prénom, nom, téléphone (indicatif jamais doublé, `lib/phone.ts`), e-mail facultatif, **service payé** (texte libre avec suggestions : catalogue + services déjà saisis), montant payé en FCFA (facultatif), date du paiement/de l'activation, note interne.                                                                                                                                                 |
| D4  | Traçabilité : chaque fiche garde son auteur (profil + libellé figé) et sa date ; un historique d'événements (`CREE`, `MODIFIE`, `CONTACTE`, `EMAIL_ENVOYE`, `RECU_EMIS`, `RECU_ENVOYE`, `ARCHIVE`, `RESTAURE`). **L'assistant ne supprime jamais** : il archive avec un motif (visible du propriétaire). Seul l'administrateur supprime définitivement (journal d'audit).                                            |
| D5  | Un téléphone déjà enregistré est signalé, jamais refusé (un client peut acheter deux services).                                                                                                                                                                                                                                                                                                                      |
| D6  | Contacter : WhatsApp (numéro du CLIENT, message prérempli), appel, e-mail. « J'ai contacté » note l'événement avec l'auteur (même idée que « J'ai relancé »).                                                                                                                                                                                                                                                        |
| D7  | E-mail automatique au client : **interrupteur du propriétaire, ÉTEINT par défaut** (rien ne part avant qu'il ait vu et validé le message). Allumé : à l'enregistrement, si un e-mail est saisi, une case « Envoyer l'e-mail de confirmation » (cochée) ; renvoi manuel possible. Garde-fous : 3 envois au plus par fiche, 1 par minute, envoi « réservé » en base avant l'appel réseau. Journalisé dans `email_log`. |
| D8  | « Nos autres services » : bloc dans les e-mails (confirmation et reçu), construit depuis le **catalogue réel** (familles de services, types de produits, liens vers le site). Aucun texte, prix ni promesse inventés. Le PDF du reçu reste sobre (aucune publicité).                                                                                                                                                 |
| D9  | Reçu : exige un montant ; même numérotation `REC-AAAA-NNNNNN` (séquence `receipt_number_seq`, jamais deux fois le même numéro) ; même PDF que les reçus de commande ; téléchargeable/envoyable par l'assistant (pour SES fiches) et par l'administrateur ; chaque émission/envoi est un événement visible du propriétaire. Pas une facture fiscale (comme les autres reçus).                                         |
| D10 | Vue du propriétaire : `/admin/clients-whatsapp` (toutes les fiches, filtres assistant/service/période/archivées, recherche, chiffres, export CSV pour Excel, interrupteur d'e-mail avec aperçu exact du message), fiche détaillée avec historique ; `/admin/equipe` et le tableau de bord montrent, par assistant : fiches, montant déclaré, e-mails, reçus.                                                         |
| D11 | Migration additive appliquée en production AVANT le déploiement (tables nouvelles, RLS activée sans politique, droits retirés à `anon`/`authenticated`) ; l'ancien code l'ignore.                                                                                                                                                                                                                                    |
| D12 | Toutes les adresses imprimées ou envoyées = `PUBLIC_BASE_URL` (`https://www.reference-informatique.com`), jamais `SITE.url`.                                                                                                                                                                                                                                                                                         |

## Étapes et prompts

Chaque étape : implémenter, **tester**, corriger, commiter. Contrôles de fond après chaque
étape : `npx tsc --noEmit`, `npm run lint`, `npm test`.

### Étape 1 — Base de données

> Écris la migration `20261210000000_whatsapp_clients` et le schéma Prisma : tables
> `whatsapp_clients` (prénom, nom, téléphone, e-mail nul, service, montant nul, date, note nulle,
> auteur `created_by_id` nul → `profiles` ON DELETE SET NULL + `created_by_label`, état d'envoi
> d'e-mail `email_sent_at`/`email_send_count`, reçu `receipt_number` unique nul +
> `receipt_issued_at`, archivage `archived_at`/`archive_reason`, dates) et
> `whatsapp_client_events` (fiche en cascade, type, détail, acteur, date). Index sur auteur,
> téléphone, e-mail, date. RLS activée sans politique, droits retirés à `anon`/`authenticated`.

**Test :** `prisma validate`, `prisma generate`, `tsc` ; application en production, requête de
contrôle (tables, colonnes, index, RLS) ; le site actuel continue de répondre.

### Étape 2 — Règles pures

> `lib/whatsapp-clients/rules.ts` : schémas Zod (création/modification), nettoyage du texte,
> téléphone canonique, garde-fous d'e-mail (interrupteur, e-mail valide, 3 envois, 1/minute),
> éligibilité du reçu (montant > 0), types d'événements, message WhatsApp prérempli,
> suggestions de services, chiffres (`summarize`), export CSV pour Excel (BOM, « ; », formules
> neutralisées).

**Test :** `tests/whatsapp-clients.test.ts` : champs invalides, accents, indicatif jamais doublé,
chaque refus d'envoi, bornes (3 envois, 59 s/61 s), CSV (guillemets, formule `=…`, accents).

### Étape 3 — Couche de données

> `lib/whatsapp-clients/server.ts` (client Prisma injectable) : créer (avec doublon signalé),
> corriger, lister (les miennes / toutes + filtres), lire, archiver/restaurer, supprimer,
> noter un contact, réserver un envoi d'e-mail, attribuer le numéro de reçu, événements.
> Chaque lecture « assistant » est filtrée par auteur dans la requête elle-même.

**Test :** script de bout en bout dans une transaction annulée (aucune trace en base).

### Étape 4 — E-mails (confirmation, reçu, autres services)

> Gabarits `whatsapp-client-confirmation.tsx` et `whatsapp-client-receipt.tsx` + bloc partagé
> « Nos autres services » (catalogue réel) ; `sendWhatsappClientEmail` / `sendWhatsappClientReceipt`
> dans `lib/email/send.ts` ; aperçu HTML exact pour l'administration ; interrupteur dans
> `site_settings`.

**Test :** rendu des gabarits (prénom/service/montant échappés, aucun numéro de téléphone du
client, liens `PUBLIC_BASE_URL`), le bloc ne contient que des familles réelles du catalogue.

### Étape 5 — Reçus des clients WhatsApp

> `lib/receipts/whatsapp.ts` : construit `ReceiptData` depuis la fiche (même PDF), numéro
> attribué à la première émission ; route `/api/recu/whatsapp/[id]` (administrateur vérifié ou
> assistant auteur de la fiche, « introuvable » pour tout autre).

**Test :** refus sans montant ; numéro stable au 2e appel et jamais partagé avec une commande ;
PDF valide ; accès croisés refusés (assistant B ne lit pas la fiche de l'assistant A).

### Étape 6 — Espace de l'assistant

> Entrée de menu « Clients WhatsApp » ; `/assistant/clients` (liste en cartes, recherche,
> chiffres), `/assistant/clients/nouveau` (formulaire mobile d'abord, doublon signalé, case
> e-mail seulement si l'interrupteur est allumé, aperçu du message), `/assistant/clients/[id]`
> (tous les détails, contacter, modifier, e-mail, reçu, archiver, historique).

**Test :** garde d'accès (assistant A ≠ fiche de B), fixture visuelle 320/390/1440, aucun
débordement ni erreur de console.

### Étape 7 — Vue du propriétaire

> `/admin/clients-whatsapp` (tout, filtres, chiffres, CSV, interrupteur + aperçu exact),
> `/admin/clients-whatsapp/[id]` (détails, historique, mêmes actions, suppression), entrée de menu,
> carte « Clients WhatsApp » du tableau de bord, comptes par assistant dans `/admin/equipe`.

**Test :** captures, interrupteur sans effet de bord quand rien ne change, export CSV relu.

### Étape 8 — Recette complète et déploiement

> Tous les audits (parcours des packs 28/28, liens, accessibilité, débordement, console),
> `npm test`, build ; script de bout en bout ; migration appliquée en production ; fusion dans
> `master`, poussée, vérification de la production, mémoire.

## Cases

- [x] 1 Base de données (migration prête et validée ; application en production en attente d’accord)
- [x] 2 Règles pures
- [x] 3 Couche de données
- [x] 4 E-mails
- [ ] 5 Reçus
- [ ] 6 Espace de l'assistant
- [ ] 7 Vue du propriétaire
- [ ] 8 Recette et mise en ligne
