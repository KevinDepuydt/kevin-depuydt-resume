# Assistant CV dans l'app — design

Date : 2026-12-09 · Statut : à valider par Kevin (les points marqués *mon choix* sont des propositions de Claude, à vérifier)

## Intention

Ramener dans l'interface la boucle de travail menée avec Claude Code le 2026-12-09 sur l'offre « Développeur Front-End React Senior » :

- **itérer sur un CV** pour une offre : retravailler l'accroche, des puces, des compétences en fonction de l'offre et du score ATS, demander plusieurs versions, discuter d'une tournure (« fais-moi 3-4 propositions », « viser plus ambitieux sonne bizarre ») ;
- **ajouter des faits à la bibliothèque** en une phrase (« j'ai fait des tests Jest / React Testing Library / Playwright sur toutes mes expériences depuis Botfuel », « ajoute Rigueur à mes soft skills ») et les intégrer au CV ;
- **évaluer** le CV avec les recruteurs simulés.

Aujourd'hui, tout cela passe par le terminal, un export, un fichier patch et un import ; une correction après import (l'accroche) doit être recollée à la main. L'objectif est de pousser le concept de « fabrique à CV » : tout gérer dans l'app.

## Objectifs

- Un **assistant de discussion** par CV, dans la page de composition, qui connaît le CV, l'offre liée, la bibliothèque (dossiers compris) et le score ATS.
- Des **actions ciblées** (boutons) qui passent par le même moteur : « Améliorer pour l'offre » sur un élément du CV, « Évaluer », « Générer un CV pour l'offre ».
- Des **propositions** que Kevin valide une par une avant toute écriture.
- L'**évaluation** par 5 recruteurs simulés, agrégée comme dans la skill `cv-ats-evaluate`.
- La **génération** d'un CV complet pour une offre, comme la skill `cv-ats-build`.

## Non-objectifs

- Backend, compte, synchronisation : l'app reste statique, la clé API reste dans le navigateur (table `settings`, comme l'extraction des critères).
- Supprimer les skills Claude Code : elles restent utilisables (CLI `npm run ats`) et partagent les règles de rédaction avec l'app.
- Exporter les discussions dans le fichier d'export.
- Imiter un ATS précis ou ajouter de nouvelles règles de score.

## Anti-objectifs (échec même si ça marche)

- Une écriture sans validation explicite de Kevin (décision de Kevin).
- Une modification d'une variante existante partagée : un autre CV change sans que Kevin l'ait voulu (décision de Kevin : toujours une nouvelle variante dédiée au CV).
- L'assistant invente un fait, un chiffre, une techno, une date absents des dossiers, des variantes existantes ou de ce que Kevin a dit dans la discussion.
- Le score monte par bourrage de mots-clés ou par texte caché.
- Une proposition appliquée sur des données qui ont changé depuis qu'elle a été écrite (écrasement silencieux).

## Contraintes

- `src/core/` reste pur (pas de React, Dexie, DOM) ; le score ATS (`scoreCv`) et la validation y sont déjà.
- Écritures par mutateurs dans une transaction Dexie (`updateCv(id, fn)`, `updateEntry`, `updateProfile`), comme le reste de l'app.
- Appels Claude depuis le navigateur avec `@anthropic-ai/sdk` (`dangerouslyAllowBrowser`), client injectable pour les tests (modèle de `core/ats/extract.ts` : interface `MessagesClient`, `ExtractionError`).
- UI : Tailwind + shadcn/ui, textes en français, icônes `lucide-react`, `IconAction` (aria-label + tooltip), `useConfirm` pour les confirmations ; jamais de Tailwind dans le code du CV.
- Coût : chaque échange fait plusieurs appels au modèle choisi dans les Réglages (Opus par défaut) ; l'évaluation en fait 5.

## Approches considérées

- **A. Assistant par outils** : boucle d'appels d'outils dans le navigateur (lire le CV, la bibliothèque, l'offre, scorer un brouillon, soumettre une proposition, lancer l'évaluation), discussion conservée par CV. Reproduit la session ; plus gros chantier, plusieurs appels par échange.
- **B. Actions ciblées sans discussion** : un bouton par élément, un appel, une proposition. Simple et prévisible, mais perd l'itération libre et l'ajout de faits en une phrase.
- **C. Claude Code comme moteur, l'app comme interface** via un serveur local : casse le principe d'app statique. Écartée.

Choix de Kevin : **A et B ensemble**, sur un seul moteur. Les boutons de B envoient un message prérempli dans la discussion du CV ; leurs propositions sont les mêmes cartes, et Kevin peut enchaîner (« reformule », « plus court »).

## Décisions de Kevin

- L'assistant **propose**, Kevin **valide** avant toute écriture.
- Un changement de texte **crée toujours une nouvelle variante dédiée au CV** ; il ne modifie jamais une variante existante partagée.
- Les deux modes (discussion et boutons ciblés) coexistent.
- Un fait donné dans la discussion et la proposition de texte qui s'en sert sont **liés** : appliqués ensemble, dans une même carte.

## Design

### 1. Propositions (`src/core/assistant/proposal.ts`, pur)

Une proposition est une opération typée que l'app sait prévisualiser, scorer et appliquer :

| `type` | Effet à l'application |
|---|---|
| `headline` | Crée (ou met à jour, voir variantes dédiées) une variante d'accroche `{ title, introduction }` FR + EN, et la sélectionne dans le CV. |
| `entryVariant` | Crée (ou met à jour) une variante d'une entrée existante, FR + EN, et la sélectionne dans le CV (ajoute l'élément à sa section s'il n'y est pas, à la position indiquée). |
| `newEntry` | Crée une entrée dans la bibliothèque (tout `kind`, `facts`, une variante FR + EN) et, si demandé, l'ajoute au CV. Ex. : soft skill « Rigueur ». |
| `dossier` | Ajoute du texte au dossier d'une expérience ou formation (ajout en fin de rubrique du gabarit `DOSSIER_TEMPLATE`, jamais de suppression). *Mon choix* : ajout seul, pour ne rien perdre du dossier existant. |
| `group` | Plusieurs propositions appliquées ensemble, dans une transaction (ex. : `entryVariant` + `dossier` pour un fait donné dans la discussion). Distinct des alternatives (« 3-4 versions »), dont une seule est appliquée. |
| `layout` | Retire un élément du CV, en réactive un, change l'ordre des sections ou des éléments (sans toucher aux textes). |
| `newCv` | Un `CvPatch` complet (format existant de `core/patch.ts`) : génération d'un CV pour une offre. Revu dans `PatchReviewDialog`, appliqué par `importPatch`. |

Chaque proposition porte :

- une **justification** courte (une phrase : pourquoi ce changement pour cette offre) ;
- les **empreintes** (`variantHash` existant, étendu au dossier et à l'élément du CV) des **seuls éléments qu'elle lit ou modifie** (*mon choix* : une proposition sur l'accroche ne devient pas périmée parce qu'une expérience a été appliquée) ; si l'une a changé avant application, la carte affiche « Les données ont changé depuis cette proposition » et « Appliquer » est désactivé (« Reformuler » reste disponible).

Fonctions pures : `validateProposal(proposal, state)` (ids connus, kinds, champs FR + EN non vides, règles du patch), `applyProposal(state, proposal)` (renvoie le nouvel état `{ library, cvs }` en mémoire), utilisée aussi pour le **score après** : `scoreCv` sur l'état appliqué en mémoire.

### 2. Variantes dédiées

- *Mon choix* : nouveau champ optionnel `Variant.cvId?: string` (exporté, importé, accepté par le patch) : la variante a été créée par l'assistant pour ce CV.
- Une proposition sur un élément dont la variante sélectionnée a `cvId === cv.id` **et** n'est utilisée par aucun autre CV met à jour cette variante ; sinon elle en crée une nouvelle avec `cvId = cv.id`. Évite d'empiler des variantes intermédiaires à chaque « reformule ».
- Nom de la variante : `<nom du CV> · <AAAA-MM-JJ>` (*mon choix*). Ids : `newId()` (plus de préfixe `ats-` obligatoire hors patch).
- La duplication d'un CV (`duplicateCv`) ne recopie pas `cvId` sur les variantes : la copie partage les variantes jusqu'à ce que l'assistant en crée de nouvelles pour elle.
- *Mon choix* : à la suppression d'un CV, ses variantes dédiées (`cvId` = ce CV) sont supprimées **seulement si aucun autre CV ne les utilise** (sinon elles restent, `cvId` retiré). Dans l'éditeur de bibliothèque, une variante dédiée porte un badge « CV : <nom> ».
- *Mon choix* : une carte appliquée qui a mis à jour une variante sur place conserve le texte d'avant et propose « Rétablir » (nouvelle proposition inverse, validée comme les autres) tant que la variante n'a pas changé depuis.
- Les patchs (import de fichier et génération) gardent le préfixe `ats-` exigé par `validatePatch` ; `cvId` y est accepté. Les autres propositions utilisent `newId()`.

### 3. Cartes de proposition (UI)

Dans la discussion, une carte par proposition :

- en-tête : type et cible (« Accroche », « Expérience · Développeur Front-End React Senior — Axiome Solution », « Nouvelle soft skill ») ;
- différences avant → après par champ, dans la langue du CV, l'autre langue repliée ;
- score ATS avant → après (et les pénalités qui apparaissent ou disparaissent : bourrage, dépassement de page estimé par le nombre de mots) ;
- boutons « Appliquer » (une transaction Dexie), « Ignorer », « Reformuler » (envoie « Reformule cette proposition » avec la carte en contexte) ;
- statut persistant : en attente / appliquée / ignorée / périmée.

Plusieurs propositions alternatives (« fais-moi 3-4 versions ») s'affichent comme un groupe : appliquer l'une marque les autres « non retenues ».

### 4. Moteur (`src/core/assistant/`)

- Boucle d'appels d'outils avec le SDK (comme `extract.ts`, client injectable, erreurs typées `auth`, `network`, `noApiKey`, `refusal`, `invalidResponse`).
- Outils exposés au modèle : `get_cv` (texte du CV dans l'ordre de lecture, ids des éléments), `get_library` (entrées, variantes, dossiers), `get_offer` (texte et critères), `score_draft` (score d'une proposition non soumise : permet au modèle de se corriger avant de la montrer, comme les tours de `cv-ats-build`), `propose` (soumet une proposition ; validée par `validateProposal`, une erreur est renvoyée au modèle), `evaluate` (lance l'évaluation, après confirmation de Kevin).
- Contexte système : rôle, règles de rédaction et anti-objectifs. **Une seule source pour les règles** (*mon choix*) : `redaction.md` est réécrit en termes neutres (sources de faits, format, mots-clés, deux langues, budget de longueur), sans ce qui est propre au CLI (préfixe `ats-`, note du patch, `npm run ats`, champ `words`), qui passe dans `SKILL.md` de `cv-ats-build`. L'app l'importe tel quel (`?raw`) ; une évolution des règles profite aux skills et à l'app.
- Sources de faits admises : dossiers, variantes existantes, et faits énoncés par Kevin dans la discussion (voir « Faits donnés dans la discussion »).
- **Faits donnés dans la discussion** (décision de Kevin) : un fait énoncé par Kevin est une source valable, mais une proposition de texte qui s'appuie sur un fait absent des dossiers et des variantes est **obligatoirement accompagnée** d'un ajout `dossier` qui le consigne. Les deux forment une **proposition groupée** : une seule carte, le texte du dossier modifiable avant application, un seul « Appliquer » qui écrit tout dans une transaction. `validateProposal` refuse une proposition de texte qui cite un fait de la discussion sans son ajout `dossier`, et le moteur renvoie l'erreur au modèle. Ainsi, rien n'est écrit sur le CV qui ne soit aussi dans la bibliothèque.
- Mise en cache de prompt sur le système + bibliothèque + offre pour limiter le coût.
- *Mon choix* : 8 appels d'outils au plus par message de Kevin ; au-delà, l'assistant s'arrête et le dit.
- Réponses en streaming dans la discussion.

### 5. Discussion

- Une discussion par CV, conservée dans une nouvelle table Dexie `conversations` (clé `cvId` ; messages, propositions et leur statut, résultats d'évaluation). Supprimée avec le CV. Non exportée.
- *Mon choix* : bouton « Nouvelle discussion » qui archive l'ancienne (on ne réenvoie pas tout l'historique à chaque message).
- Sans clé API : l'assistant affiche un lien vers les Réglages, comme l'extraction des critères.
- Sans offre liée : l'assistant fonctionne (réécriture, ajout de faits) mais les actions « pour l'offre » et l'évaluation sont désactivées.

### 6. Disposition dans la page de composition

*Mon choix* : la troisième colonne (actuellement le panneau Score ATS, visible à partir de 1150 px de large du conteneur) devient un panneau à deux onglets **« Score ATS » | « Assistant »** ; sous 1150 px, le même panneau à onglets passe sous l'aperçu, comme aujourd'hui. Appliquer une proposition met à jour l'aperçu et le score en direct (hooks Dexie existants).

```
┌ Sections (400) ┬──── Aperçu A4 ────┬─ [Score ATS] [Assistant] ─┐
│ Accroche  ✨    │                   │ Toi : l'intro ne colle pas │
│ Expérience      │                   │ ┌ Proposition · Accroche ┐ │
│  · Axiome   ✨  │                   │ │ - … SharePoint …       │ │
│  · Imento   ✨  │                   │ │ + … startup → CAC 40 … │ │
│ Compétences     │                   │ │ Score 75 → 75          │ │
│                 │                   │ │ [Appliquer] [Ignorer]  │ │
│                 │                   │ └────────────────────────┘ │
│                 │                   │ [ Écrire un message…     ] │
└─────────────────┴───────────────────┴────────────────────────────┘
```

### 7. Actions ciblées

- **« Améliorer pour l'offre »** (`IconAction`, icône `Sparkles`) sur chaque élément coché du panneau des sections et sur l'accroche (barre de réglages) : ouvre l'onglet Assistant et envoie « Améliore <élément> pour l'offre ». Désactivé sans offre liée.
- **« Évaluer »** dans le panneau Score ATS et en raccourci dans l'assistant.
- **« Générer un CV pour l'offre »** sur la page Offres (offre avec critères) : produit une proposition `newCv`, revue dans `PatchReviewDialog` ; après application, ouvre le nouveau CV avec sa discussion (qui contient la note de génération).

### 8. Évaluation

- 5 appels indépendants en parallèle, chacun avec le seul texte de l'offre, la liste des critères requis, le texte du CV et la grille de `cv-ats-evaluate` (même prompt, sortie JSON structurée).
- Agrégation pure (`src/core/assistant/evaluate.ts`) : moyenne, écart-type (population), min, max, accord par critère requis (prouvé / mentionné / absent), signaux et améliorations récurrents avec fréquence ; « évaluation instable » si écart-type > 10 ; calcul sur les réponses valides avec `n = 4/5` si une échoue deux fois.
- Confirmation avant lancement (« 5 appels au modèle <nom> »). Résultat affiché en carte dans la discussion et résumé (moyenne ± écart-type, date) dans le panneau Score ATS ; *mon choix* : conservé dans la discussion du CV, la dernière évaluation est relue par le panneau.
- Les améliorations proposées par les recruteurs peuvent être transformées en message à l'assistant d'un clic (« Traite cette amélioration »), qui fait des propositions sans inventer.

### 9. Génération d'un CV pour une offre

*Mon choix* : depuis la page Offres, pas de discussion (aucun CV n'existe encore) ; un dialogue de progression (« Lecture de la bibliothèque… », « Tour 2/3 : score 68 »), puis `PatchReviewDialog`. Après application, la discussion du nouveau CV est créée avec la note de génération comme premier message. La table `conversations` reste donc indexée par `cvId`.

Même démarche que `cv-ats-build` (matrice critère × preuve, composition `modern`, sections, budget ≤ ~550 mots, au plus 3 tours de `score_draft`), sortie en `CvPatch` (proposition `newCv`) avec une note (scores, critères non couverts, points à vérifier). Les variantes créées portent `cvId` du nouveau CV.

### 10. Ce qui ne change pas

- Le score ATS, son barème et le panneau existant.
- L'import de patch (Réglages) et les skills Claude Code, qui restent la voie hors ligne / sans clé API.

## Étapes de livraison

Chaque étape est utilisable seule :

1. **Propositions** : modèle, `validateProposal`, `applyProposal`, `Variant.cvId`, table `conversations`, cartes avec score avant/après et application en transaction, testés avec un moteur factice.
2. **Moteur + discussion** : boucle d'outils, onglet Assistant, streaming, règles importées depuis `redaction.md` (réécrit en termes neutres), propositions `headline`, `entryVariant`, `layout`, `dossier` et `group` (faits donnés dans la discussion).
3. **Actions ciblées** : boutons « Améliorer pour l'offre » sur l'accroche et les éléments.
4. **Bibliothèque** : proposition `newEntry` (nouvelle compétence, soft skill, langue…) et ajout de faits sans texte de CV associé.
5. **Évaluation** : 5 recruteurs, agrégation, carte et résumé dans le panneau Score ATS.
6. **Génération d'un CV** depuis la page Offres.

## Laissé au builder

- Rédaction exacte des prompts système et des descriptions d'outils (à partir des skills existantes).
- Schémas JSON des outils, gestion du streaming, découpage des composants.
- Mise en forme des différences dans les cartes.
- Messages d'erreur, dans le style de ceux de l'extraction des critères.
