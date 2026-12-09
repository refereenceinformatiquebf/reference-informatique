# Refonte complète — Référence Informatique

Plan de la refonte de l'interface, étape par étape. Chaque étape a un **prompt de construction**, un **prompt de test** et un **critère de sortie** : on ne passe à l'étape suivante que lorsque le test est passé.

**Périmètre décidé le 2026-12-09 :** uniquement Référence Informatique. Toute l'interface est redessinée (boutique, fiches, tunnel de commande, espace client, administration). Le backend est conservé tel quel : base Prisma/Supabase, SasPay, e-mails Resend, catalogue, relances, rapports.

**Références :**

- Administration : le tableau de bord de SasPay (capture fournie) — structure et ergonomie, **couleurs et polices de Boulga AI**.
- Contenu des écrans d'administration : l'administration d'Expert du Numérique (`C:\Expertdunumerique\app\admin`) — chaque fonction utile qui manque à RI est ajoutée.
- Charte : `C:\Boulga AI\boulga_ai_charte_graphique.html` (marine `#0B1F3A`, bleu `#1565C0`, fond `#F5F7FA`, DM Serif Display + DM Sans, icônes outline, rayons 4/8/12/16/pilule, mouvement 100/200/350/500 ms). Déjà portée par les jetons de `app/globals.css`.

---

## 0. Règles communes (à relire avant CHAQUE étape)

1. **Branche `refonte`.** Rien n'est poussé sur `master` avant l'étape 9. Chaque étape est un commit.
2. **Pack Windows / Pack Mac en publicité payante.** Pages `/pack-activation-*` et `/commande/<slug>` : on peut refaire le style, **jamais** le mécanisme (formulaire, liens d'achat, événements Meta, textes de prix, numéros d'assistance). Parcours testé avant et après (étape 0 et étape 9).
3. **Jamais de vraie commande en base de production.** Les tests de parcours interceptent et abandonnent tout envoi (POST), aucun paiement réel, aucun e-mail réel.
4. **Aucune couleur, aucun rayon, aucune durée en dur** : uniquement les jetons (`bg-brand`, `border-line`, `rounded-xl`, `--dur-standard`…).
5. **Mobile d'abord (390 px)**, puis 768, 1280, 1440. Aucun débordement horizontal de la page. Cibles tactiles ≥ 44 px. Texte lisible à 125–150 %.
6. **Accessibilité** : contraste AA, focus visible, `aria-current`, libellés de champs, `prefers-reduced-motion` respecté.
7. **Français uniquement.** Voix de la charte : directe, chaleureuse, concrète, jamais jargonneuse.
8. **Composants serveur par défaut** ; `"use client"` seulement pour l'interactif.
9. **Vérifications avant chaque commit :** `npx tsc --noEmit`, `npx eslint` sur les fichiers modifiés, `npm test`, captures Playwright réelles (mobile + bureau). Avant la mise en ligne : `npm run build` complet.
10. **Rien ne se supprime sans l'avoir cherché** (`Grep`) : un composant « inutilisé » peut l'être par une page oubliée.

---

## Étape 0 — Filet de sécurité

**Objectif :** pouvoir comparer avant/après et revenir en arrière.

**Prompt de construction**

> Sur la branche `refonte`, prends les captures « avant » (mobile 390 et bureau 1440) de : accueil, boutique, une fiche produit, services, une page service, pack Windows, pack Mac, commande du pack, connexion, inscription, contact, FAQ. Écris `scripts/audit/parcours-pack.mjs` qui, sans rien soumettre : ouvre la fiche du pack, vérifie le prix affiché, que le bouton d'achat mène à `/commande/<slug>`, que le formulaire se remplit, et qu'une requête d'envoi (bloquée par interception) contiendrait bien nom, e-mail et téléphone. Écris `scripts/audit/debordement.mjs` qui parcourt une liste de pages à 320, 390, 768, 1280 px et échoue si `scrollWidth > innerWidth`.

**Prompt de test**

> Lance les deux scripts sur le site actuel : ils doivent passer (c'est la référence). Lance `npm test` : tous les tests passent (nombre noté).

**Critère de sortie :** captures « avant » rangées dans `scripts/audit/avant/`, deux scripts verts, nombre de tests noté.

---

## Étape 1 — Système de design v2

**Objectif :** un noyau de composants unique pour l'administration ET le site, au niveau de la capture SasPay : cartes aérées, rayons 12–16, ombres douces, chiffres nets.

**Prompt de construction**

> Étends `app/globals.css` sans casser les jetons existants : ajoute les jetons d'administration (`--sidebar-*`, ombre `--shadow-pop`, `--radius-2xl: 20px` pour les grandes cartes) en clair, en sombre système et en bascule manuelle. Reconstruis dans `components/admin/ui.tsx` : `AdminHeader` (titre, sous-titre, rangée d'actions), `Panel` (carte 16–20 px de rayon, en-tête avec lien « Voir tout »), `StatTile` (pastille d'icône + libellé + grand chiffre + tendance/indication, variante cliquable et variante « alerte »), `ListRow` (rond d'icône + titre + méta + montant + pastille d'état), `ActionButton` (principal bleu avec ombre douce / secondaire blanc bordé, avec icône), `EmptyState` (icône, phrase, bouton), `StatusChip` (Réussi / En attente / Échoué / Remboursé, couleurs fonctionnelles de la charte). Garde les noms et signatures déjà utilisés par les 15 pages d'administration (`Kpi`, `Panel`, `ResponsiveTable`, `FilterBar`, `Facts`, `StatusBadge`…) : elles héritent du nouveau style sans modification.

**Prompt de test**

> Crée la page de fixtures `/dev/admin-kit` (hors production) qui affiche chaque composant dans tous ses états (vide, long texte, très grand montant, désactivé, focus, sombre). Capture-la à 390 et 1440 px et relis les captures : alignements, contrastes, débordements. `tsc`, `eslint`, `npm test`.

**Critère de sortie :** page de fixtures sans défaut visuel ; les pages d'administration existantes compilent inchangées.

---

## Étape 2 — Coque d'administration

**Objectif :** le cadre de la capture : menu latéral clair, barre supérieure complète.

**Prompt de construction**

> Refais `components/admin/admin-shell.tsx` : **menu latéral blanc** (16–17 rem) avec, en haut, un sélecteur d'espace façon SasPay (pastille « RI », « Référence Informatique », « Administration »), puis la navigation avec icône outline à gauche de chaque entrée, l'entrée active en **pilule bleue pleine** (texte blanc), pastilles de comptage, groupes à petit titre discret. **Barre supérieure** : champ de recherche globale (commandes, clients : redirige vers `/admin/commandes?q=`), pastille **LIVE** verte / **TEST** orange selon la clé SasPay (lue côté serveur, jamais la clé elle-même), cloche « À traiter » avec compteur et liste déroulante (clés à préparer, commandes WhatsApp, devis, messages), puce de profil (initiales, nom, menu : Voir le site, Mon espace client, Se déconnecter). **Mobile :** barre fine + tiroir blanc, recherche repliée derrière une icône. Icônes : ajoute au besoin à `components/icons` dans la grammaire existante (contour fin, 24 px).

**Prompt de test**

> Page de fixtures `/dev/admin-shell` avec fausses données. Captures 390 et 1440 px : menu ouvert/fermé, cloche ouverte, menu de profil ouvert, entrée active sur 3 pages différentes. Navigation clavier complète (Tab, Échap ferme les menus). `scripts/audit/debordement.mjs` sur la page.

**Critère de sortie :** ressemble à la capture (structure), aux couleurs Boulga ; clavier et mobile sans défaut.

---

## Étape 3 — Tableau de bord

**Objectif :** reprendre la capture : titre, deux gros boutons, grande carte de chiffres, colonne « récentes ».

**Prompt de construction**

> Refais `app/admin/page.tsx` à partir de `components/admin/dashboard-view.tsx` (vue pure, alimentée par `getDashboard()` ; la même vue sert la page de fixtures). Disposition bureau : en-tête (titre, sous-titre « Vue d'ensemble de Référence Informatique »), rangée d'actions (**Nouvelle commande** principal, **Ajouter un produit** secondaire, **Voir les paiements en attente**), puis grille 2 colonnes : à gauche la grande carte **« Ventes »** (tuiles : aujourd'hui, 7 jours, 30 jours, depuis l'ouverture ; panier moyen, conversion, commandes payées, nouveaux clients ; graphique 30 jours ; bloc **« À faire maintenant »** avec clés à préparer, commandes WhatsApp, devis, messages) ; à droite la carte **« Commandes récentes »** en `ListRow` (rond vert « + » pour payée, gris pour en attente/échouée, montant, pastille d'état, bouton **Valider** direct sur les non payées) et la carte **« Paiements en attente depuis plus d'une heure »**. Mobile : une colonne, « À faire » d'abord. Ajoute depuis l'admin d'Expert du Numérique ce qui manque et a du sens pour RI : meilleurs produits (ventes + revenu), pays des clients, répartition par canal (boutique / WhatsApp).

**Prompt de test**

> Captures 390 / 768 / 1440 avec données réalistes (page de fixtures), puis avec zéro donnée (états vides). Vérifie que chaque chiffre de la vue réelle vient de `getDashboard()` (aucune valeur inventée). Test unitaire des helpers de calcul (tendance, répartition). `tsc`, `eslint`, `npm test`.

**Critère de sortie :** comparaison côte à côte avec la capture : même hiérarchie, mêmes gestes (action rapide, liste récente, validation en un clic).

---

## Étape 4 — Pages d'administration

**Objectif :** toutes les pages au même niveau que le tableau de bord.

**Prompt de construction** (une page à la fois, dans cet ordre)

> Commandes · Clients (+ fiche) · Produits (+ édition) · Services · Devis (+ fiche) · Messages · Accès · Licences EDN · Emails · Journal · Paramètres · Témoignages · Administrateurs · Sécurité · État du système. Pour chacune : `AdminHeader` avec action principale, barre de filtres (recherche, statut, période), tableau défilant latéralement sur mobile avec première colonne figée (modèle de `order-lines.tsx`), états vides utiles (une phrase + un bouton), actions en ligne, pagination. Compare avec l'écran équivalent de l'admin d'Expert du Numérique et ajoute ce qui manque d'utile (export CSV des commandes et clients, filtre par période, recherche par téléphone, notes internes sur un client, coupons de réduction si le modèle de données le permet — sinon le signaler, ne pas inventer de table).

**Prompt de test**

> Pour chaque page : capture mobile + bureau avec données de fixture ; navigation clavier ; `debordement.mjs`. Vérifie que chaque action existante (valider, relancer, rembourser, annuler, envoyer un e-mail, accorder un accès) est toujours branchée sur la même action serveur (relire le diff : aucune `Action` supprimée ou renommée).

**Critère de sortie :** 15 pages migrées, zéro action perdue, zéro débordement.

---

## Étape 5 — Site public : cadre et pages vitrines

**Prompt de construction**

> Refais l'en-tête (`header.tsx`, `announcement-bar.tsx`), le pied de page, l'accueil, la boutique (`product-card.tsx`, filtres par pastilles, tri, recherche), Services et pages service, À propos, Contact, FAQ, pages légales. Principes : une promesse claire en une phrase au-dessus de la ligne de flottaison, une seule action principale par écran, preuves de confiance (nombre de clients, Mobile Money, WhatsApp) près des boutons d'achat, cartes produit nettes (image, nom, prix, un bouton), rails horizontaux sur mobile, zéro motif décoratif de fond. Pas de promesse que le catalogue ne tient pas.

**Prompt de test**

> Captures avant/après de chaque page à 390 et 1440 px ; `debordement.mjs` ; contrôle des liens (aucun 404 : `/sitemap.xml` parcouru) ; Lighthouse mobile : Accessibilité ≥ 95, Bonnes pratiques ≥ 95, SEO 100, Performance ≥ 85 sur l'accueil.

---

## Étape 6 — Fiches produit et packs (protégé : publicité)

**Prompt de construction**

> Restyle la fiche générique `/boutique/[slug]` et les pages des deux packs **sans toucher** aux textes de prix, aux liens vers `/commande/<slug>`, aux événements Meta (`meta-event.tsx`), au bouton « Contactez-nous » et à ses numéros d'assistance, ni aux balises de partage (aperçu WhatsApp). Les tests existants (`tests/pack-page.test.ts`) doivent passer sans modification.

**Prompt de test**

> `parcours-pack.mjs` (étape 0) : mêmes résultats qu'avant. Comparaison des balises `og:` avant/après : identiques. Captures avant/après.

---

## Étape 7 — Tunnel de commande, suivi, retour de paiement (protégé)

**Prompt de construction**

> Restyle `/commande/<slug>`, `/commande/suivi/<jeton>`, `/commande/retour` : mêmes champs, mêmes validations, mêmes actions serveur. Clarté d'abord : étapes visibles, total toujours à l'écran, messages d'erreur humains, état « paiement en cours de vérification » rassurant, bouton WhatsApp d'assistance conservé.

**Prompt de test**

> `parcours-pack.mjs` + page de retour avec les trois issues simulées (payé, en attente, échoué) par fixtures ; aucune commande réelle créée (compter les commandes en base avant/après : identique).

---

## Étape 8 — Espace client et authentification

**Prompt de construction**

> Restyle connexion, inscription, mot de passe oublié, réinitialisation, vérification, et l'espace client (commandes, formations, licences Windows et Mac, guide d'activation) avec le même noyau que l'administration : cartes, listes, pastilles d'état. Le client voit d'un coup d'œil ce qu'il a acheté et le bouton pour y accéder.

**Prompt de test**

> Captures mobile + bureau avec fixtures ; clavier ; `debordement.mjs`.

---

## Étape 9 — Recette finale et mise en ligne

**Prompt de construction**

> Recette de bout en bout : tous les scripts d'audit, `npm test`, `npm run build` complet, Lighthouse, liste de contrôle ci-dessous. Si tout est vert : fusion de `refonte` dans `master`, poussée, vérification du déploiement Vercel, puis re-test du parcours pack **en production** (sans rien soumettre) et comparaison des captures.

**Liste de contrôle finale**

- [x] Parcours pack identique à l'étape 0 (prix, liens, formulaire, événements Meta). 28/28, en local et sur le build de production.
- [x] Aucune page ne déborde de 320 à 1440 px. 75/75 sur les pages publiques, 50/50 sur les fixtures.
- [x] Toutes les actions d'administration branchées : les pages gardent leurs formulaires et actions serveur ; contrôle par fixtures, tsc, eslint et lecture du code (les pages réelles exigent une connexion).
- [x] Aperçus de partage (`og:`) inchangés : titres, descriptions et image identiques à la production (image identique octet pour octet).
- [x] Rapports 9 h / 13 h / 19 h et relances toujours déclenchés : `vercel.json` et `relances.yml` absents du diff.
- [x] Aucune clé secrète dans le code, les captures ou les journaux (captures ignorées par Git, diff balayé).
- [x] Mémoire projet mise à jour.

---

## Bilan de la recette (2026-12-09)

- `npm test` : 213 tests verts · `tsc` et `eslint` sans erreur · `npm run build` complet : 47 pages.
- Build de production démarré : fixtures `/dev/*` en 404, `/admin` et `/espace-client` en 307 (connexion exigée).
- Audits : parcours pack 28/28 · débordement 75/75 + 50/50 · liens 48/48 · accessibilité 10/10 · console (hydratation, exceptions) 44/44 sur dev et 32/32 sur la production locale · coque 27/27 · tableau de bord 10/10 · espace client 19/19.
- Commandes en base avant/après les audits : 224 / 224 (127 payées, 221 profils) : aucun audit n'écrit.
- Non réalisé : Lighthouse (lancement refusé par le système de sécurité de l'environnement) ; capture des pages d'administration réelles avec données (connexion exigée, contournement refusé) : à contrôler à l'œil après déploiement.
