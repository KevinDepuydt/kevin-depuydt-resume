# Guide d'utilisation — CV factory

Ce guide explique comment se servir de l'application (bibliothèque, CV, offres, score ATS) et des agents Claude Code qui génèrent un CV optimisé pour une offre.

- [1. Principe](#1-principe)
- [2. Lancer l'app](#2-lancer-lapp)
- [3. La bibliothèque](#3-la-bibliothèque)
- [4. Composer un CV](#4-composer-un-cv)
- [5. Les offres](#5-les-offres)
- [6. Le score ATS](#6-le-score-ats)
- [7. Imprimer en PDF](#7-imprimer-en-pdf)
- [8. Réglages et sauvegarde](#8-réglages-et-sauvegarde)
- [9. L'agent : générer un CV pour une offre](#9-lagent--générer-un-cv-pour-une-offre)
- [10. Le CLI `npm run ats`](#10-le-cli-npm-run-ats)
- [11. Bien rédiger : les règles que suit l'agent](#11-bien-rédiger--les-règles-que-suit-lagent)
- [12. Dépannage](#12-dépannage)

---

## 1. Principe

L'app sépare **le contenu** de **sa mise en forme** :

| Notion | Ce que c'est |
|---|---|
| **Bibliothèque** | Ton profil (nom, coordonnées, photo, accroches) et toutes tes **entrées** réutilisables : expériences, compétences techniques, savoir-être, formations, langues, loisirs, références. |
| **Variante** | Une version du texte d'une entrée, rédigée en français **et** en anglais. Une expérience peut avoir une variante longue, une courte, une orientée React, etc. |
| **Dossier** | Notes libres (Markdown, en français) attachées à une expérience ou une formation, **jamais imprimées**. C'est la matière première de l'agent. |
| **CV** | Une composition : quelles entrées, dans quelle variante, dans quel ordre, avec quelle langue, quel thème et quel gabarit. |
| **Offre** | Une annonce collée dans l'app, dont Claude extrait les **critères** (compétences, titre, formation…). |

Toutes les données vivent **dans le navigateur** (IndexedDB). Il n'y a pas de serveur : pense à exporter régulièrement (voir [§8](#8-réglages-et-sauvegarde)).

## 2. Lancer l'app

```bash
npm install
npm run dev        # http://localhost:5173
```

Au premier lancement, la base vide est remplie avec le contenu de départ (`src/data/seed.json`). L'interface est prévue pour un écran de 1280 px ou plus.

La barre latérale donne accès à : **Mes CV**, **Bibliothèque**, **Offres**, **Réglages**.

## 3. La bibliothèque

Page en deux volets : la liste à gauche (avec **Filtrer**), l'éditeur à droite.

### Profil

- **Informations** : nom, coordonnées (e-mail, téléphone, LinkedIn, réseaux), photo de profil.
- **Accroches** : variantes du titre et de l'introduction placés en tête du CV. Dans l'introduction, `{{years}}` est remplacé automatiquement par le nombre d'années d'expérience.

### Entrées

**Ajouter une entrée**, choisir son type, puis remplir ses variantes :

- **Ajouter / Dupliquer / Supprimer la variante** depuis la barre de variantes ; chaque variante a un **nom** (« par défaut », « courte », « ATS · … »).
- Chaque champ existe en **Français** et en **English**. « Traduction manquante » signale une langue vide (le CV utilisera alors l'autre langue).
- Les champs se sauvegardent **à la sortie du champ**.

Champs d'une variante d'expérience :

| Champ | Usage |
|---|---|
| Intitulé de poste, date, type de contrat, lieu | En-tête de l'expérience. Formats de date reconnus pour le score : `MM/YYYY - MM/YYYY`, `MM/YYYY - Aujourd'hui`, `YYYY - YYYY`. |
| Technologies | Ligne de technos sous l'expérience. |
| Description | Texte libre. **S'il est rempli, il remplace contexte + puces à l'impression.** |
| Contexte | Une phrase de contexte. |
| Détails | Les puces. |

### Le dossier d'une expérience

Le champ **« Dossier (non imprimé) »** (expériences et formations) reçoit tout ce que tu as fait, en détail, sans souci de longueur. Un dossier vide affiche le gabarit :

```markdown
## Contexte
Entreprise, secteur, taille, équipe, clients.

## Rôle et périmètre
Responsabilités, autonomie, encadrement.

## Projets
### <projet>
- Problème :
- Actions :
- Stack :
- Résultat :

## Technologies et méthodes
Liste exhaustive, avec le niveau d'usage.

## Réalisations chiffrées
Chiffres vérifiables.

## À ne pas dire
Confidentialité, noms de clients.
```

Pourquoi c'est important : l'agent **n'invente rien**. Il ne peut écrire dans un CV que ce qui figure dans un dossier ou une variante existante. Un dossier riche (projets, stack, chiffres) = des CV ciblés de meilleure qualité. Pour t'aider à le remplir, voir la skill [`cv-dossier`](#étape-1--étoffer-les-dossiers-cv-dossier).

## 4. Composer un CV

**Mes CV** liste tes CV : **Nouveau CV**, ouvrir, **Dupliquer**, **Imprimer**, **Supprimer**.

La page de composition a trois zones :

1. **Les panneaux de sections** (à gauche) : pour chaque section, cocher les entrées à inclure, choisir leur variante (**Variante de …**), modifier le texte de la variante (**Modifier le texte de …**), réordonner les sections (**Monter / Descendre la section**).
2. **L'aperçu A4** au centre, mis à jour en direct.
3. **Le panneau de droite** (sur grand écran, sinon sous l'aperçu) avec deux onglets : **Score ATS** (quand le CV est lié à une offre) et **Assistant** (voir [L'assistant](#lassistant)).

**Réglages du CV** (barre du haut) :

| Réglage | Effet |
|---|---|
| Nom | Nom du CV dans la liste. |
| Langue | FR ou EN : la langue dans laquelle les variantes sont imprimées. |
| Thème | Couleurs du CV. |
| Gabarit | **Deux colonnes** (barre latérale sombre, photo) ou **Moderne (ATS)** (une colonne soignée, recommandé pour les ATS). |
| Photo | Afficher ou non la photo. |
| Accroche | La variante d'accroche du profil à utiliser. |
| Offre liée | L'offre contre laquelle le CV est scoré. |

Le message **« Le CV dépasse une page »** apparaît quand le contenu déborde de l'A4.

## 5. Les offres

1. **Nouvelle offre** : titre, entreprise, **texte de l'offre** (copier-coller l'annonce entière), puis **Créer l'offre**.
2. **Extraire les critères** : Claude lit l'offre et produit la liste des critères. Il faut une clé API (voir [§8](#8-réglages-et-sauvegarde)).
3. Relire et corriger les critères :
   - **Libellé** : le terme tel qu'il doit apparaître dans le CV ;
   - **Synonymes**, séparés par des virgules (ex. `ReactJS, React.js`) : ils comptent comme le libellé ;
   - **Catégorie** : compétence technique, savoir-être, intitulé de poste, domaine, formation… ;
   - **Importance** : obligatoire ou souhaité.
4. **Ajouter un critère** à la main si l'extraction en a oublié un. **Ré-extraire** écrase les critères actuels.

La qualité du score dépend de ces critères : prends deux minutes pour les vérifier.

### Générer un CV pour l'offre

Le bouton **Générer un CV pour l'offre** (fiche de l'offre ; il faut une clé API et des critères extraits : sinon le bouton est désactivé avec « Ajoutez une clé API dans les Réglages » ou « Extrayez d'abord les critères ») demande confirmation, puis Claude écrit de nouvelles variantes (accroche, expériences, compétences) tirées de ta bibliothèque et de tes dossiers, et un CV lié à l'offre. Une fenêtre affiche la progression (lecture de la bibliothèque, jusqu'à 3 tours de score, finalisation) ; **Annuler** l'interrompt sans rien écrire (Échap ou un clic hors de la fenêtre ne l'interrompent pas). À la fin, la fenêtre de revue montre les textes ajoutés et le CV créé : rien n'est enregistré avant **Appliquer**. Les données sont revalidées au moment de la revue : si tu les as modifiées pendant la génération et que le patch ne s'applique plus (« Le patch ne s'applique plus : … »), **Appliquer** est désactivé ; une simple variante modifiée n'affiche qu'un avertissement. Si la génération échoue, la fenêtre affiche le message et **Fermer** : relance en cliquant de nouveau sur **Générer**. Si l'application échoue, la revue reste ouverte avec l'erreur et tu peux recliquer sur **Appliquer**. **Télécharger le patch** est toujours disponible dans la revue, pour l'importer plus tard (Réglages → « Importer un patch »). Fermer un CV généré non appliqué demande confirmation. Chaque génération coûte jusqu'à 8 appels au modèle choisi dans **Réglages** (3 tours de score au plus).

## 6. Le score ATS

Un ATS (logiciel de tri de candidatures) lit le CV en texte brut et cherche les termes de l'offre. Le score de l'app imite ce tri de façon **déterministe** : même CV, même offre, même score.

### Calcul

**1. Score mots-clés.** Chaque critère pèse **3** s'il est obligatoire, **1** s'il est souhaité. Il rapporte un crédit selon l'endroit où il est trouvé (libellé ou synonyme, sans tenir compte des accents ni de la casse) :

| Où le critère apparaît | Crédit |
|---|---|
| Dans une expérience récente (terminée il y a 5 ans ou moins, ou en cours) | 1 |
| Seulement dans des expériences plus anciennes | 0,8 |
| Dans le titre de l'accroche, pour un critère de catégorie « intitulé de poste » | 1 |
| Seulement dans l'accroche (autres catégories), les compétences ou les autres sections | 0,6 |
| Absent | 0 |

Score mots-clés = 100 × points gagnés / poids total, arrondi. Un critère compte **une seule fois**, même répété.

Seul le texte **imprimé** compte (une description non vide masque contexte et puces : ce sont alors eux qui ne comptent plus).

**2. Pénalités de structure :**

| Problème affiché | Pénalité |
|---|---|
| Gabarit deux colonnes | −10 |
| Coordonnées incomplètes (e-mail ou téléphone manquant) | −10 |
| Langue différente de l'offre | −15 |
| Dépasse une page | −5 |
| Titre différent de l'offre (le titre de l'accroche ne reprend pas tous les mots significatifs du titre de l'offre, une fois retirés « H/F », parenthèses, contrat, lieu…) | −5 |
| Répétition de mots-clés (un terme de critère plus de 3 fois dans la prose, ou plus de 50 compétences listées) | −5 |

**3. Plafond.** S'il manque un critère **obligatoire**, le score est plafonné à **75** (badge « max 75 »).

Score final = score mots-clés − pénalités, borné entre 0 et 100, puis plafonné si besoin.

### Le panneau

- **Critères** : chaque critère, où il a été trouvé et son crédit.
- **Suggestions cliquables** : « Activer « variante » de … », « Ajouter … », « Ajouter aussi … » quand une autre variante ou une entrée non cochée contient un critère manquant ; **« Utiliser l'accroche « … » »** quand une autre accroche couvre le titre de l'offre.
- **Structure** : les pénalités ci-dessus, avec le détail (termes répétés, mots du titre manquants…).
- **Conseils** (sans pénalité) : part des puces qui contiennent un chiffre ; sigles imprimés sans leur forme longue (ou l'inverse), par ex. écrire « intégration continue (CI/CD) ».

> Le score est un repère, pas une fin en soi. Un CV à 100 qui se lit mal sera écarté par le recruteur humain qui le lit ensuite.

## L'assistant

L'onglet **Assistant** de la page de composition ouvre une discussion avec Claude à propos du CV en cours. Il faut une clé API dans **Réglages** (sinon un message te renvoie vers la page). Si le CV est lié à une offre, l'assistant s'en sert pour adapter les textes ; sans offre, il peut réécrire et consigner des faits, mais pas adapter à une offre.

**Discuter.** Écris dans la zone « Message » (Entrée envoie, Maj+Entrée saute une ligne) : « réécris l'accroche », « mets l'expérience X en avant », « remonte les compétences React »… L'assistant lit le CV, peut en calculer le score ATS et te répond par du texte et des **propositions**.

**Les propositions** sont des cartes qui montrent les différences champ par champ (ancien texte barré, nouveau texte), le score ATS avant → après (pénalités ajoutées ou retirées) et le nombre de mots. Rien n'est écrit tant que tu ne cliques pas :

- **Appliquer** : écrit la proposition (nouvelle variante, accroche, réorganisation des sections ou des entrées).
- **Ignorer** : la proposition est écartée. Quand l'assistant en propose plusieurs variantes alternatives, appliquer l'une marque les autres « Non retenue ».
- **Reformuler** : demande à l'assistant une nouvelle version de cette proposition ; si tu as modifié le texte du dossier dans la carte, ton texte modifié lui est envoyé avec la demande.
- **Rétablir le texte précédent** (sur une proposition appliquée) : remet les variantes modifiées dans leur état d'avant.

**Variantes dédiées.** Les textes écrits par l'assistant sont des variantes réservées au CV en cours (badge « CV : <nom> » dans la barre de variantes). Une variante n'est modifiée sur place que si elle est dédiée à ce CV et utilisée par aucun autre ; sinon une nouvelle variante est ajoutée et l'existante reste intacte. Supprimer un CV supprime ses variantes dédiées que plus aucun autre CV n'utilise.

**Faits ajoutés au dossier.** Si tu donnes un fait dans la discussion (un chiffre, un projet…) et que l'assistant l'utilise dans un texte, la proposition est **groupée** avec une partie « Dossier · <section> » : le fait est consigné dans le dossier de l'expérience (non imprimé). Tu peux modifier ce texte dans la carte avant d'appliquer.

**Propositions périmées.** Si tu modifies les données après qu'une proposition a été faite (texte, sélection, ordre), la carte affiche « Les données ont changé depuis cette proposition » et **Appliquer** est désactivé : demande-lui de la refaire.

**Nouvelle discussion** (icône en haut du panneau) archive la discussion actuelle et en commence une vide ; les propositions déjà appliquées restent en place. Il y a une discussion active par CV, conservée dans le navigateur ; elle n'est **pas** incluse dans l'export, et un import complet supprime les discussions des CV absents du fichier importé.

**Améliorer pour l'offre.** Quand le CV est lié à une offre, une icône étincelle « Améliorer pour l'offre » apparaît sur chaque élément sélectionné du panneau des sections et à côté du choix « Accroche » dans les réglages du CV : elle ouvre l'assistant et lui envoie la demande. Plusieurs clics pendant une réponse sont mis en file : les demandes partent une à une, dans l'ordre. Sans offre liée (ou si l'offre liée a été supprimée), l'icône est désactivée et indique pourquoi.

**Nouvelles entrées.** L'assistant peut proposer d'ajouter une compétence, une expérience, etc. à la bibliothèque (avec, pour une expérience ou une formation, un dossier). Si une entrée équivalente existe déjà, la proposition est refusée : l'assistant doit proposer une variante ou un ajout au CV.

**Évaluer.** Dans le panneau ATS, **Évaluer** (CV lié à une offre ; le même bouton est dans l'en-tête de l'assistant) fait juger le CV par 5 recruteurs simulés indépendants puis une synthèse. La carte d'évaluation donne la moyenne, l'écart-type, le min et le max, l'accord par critère requis (prouvé / mentionné / absent) et les améliorations récurrentes, que tu peux envoyer à l'assistant. « Évaluation instable » signale un écart-type supérieur à 10 ; « Évaluation sur {n} réponses valides sur {total} » s'affiche quand des réponses invalides ou en erreur (réseau, limite de débit) ont été écartées ; une clé API refusée fait échouer l'évaluation ; les décomptes du tableau sont de la forme x/n. Le panneau ATS rappelle la dernière évaluation (« Recruteurs : moyenne ± écart-type »). L'assistant peut aussi suggérer de lancer une évaluation.

**Coût.** Chaque message déclenche plusieurs appels au modèle choisi dans **Réglages** (lecture du CV, calcul de score, propositions : jusqu'à 8 appels d'outils par message), facturés sur ta clé API. Une évaluation fait 6 appels (5 recruteurs + une synthèse, jusqu'à 11 si des réponses sont à relancer) ; une génération de CV en fait jusqu'à 8 (3 tours de score au plus).

## 7. Imprimer en PDF

Depuis la liste ou la composition : **Imprimer** ouvre la vue d'impression ; `cmd+P` → « Enregistrer au format PDF », format A4, avec les graphiques d'arrière-plan activés (pour la barre sombre du gabarit deux colonnes).

## 8. Réglages et sauvegarde

- **Claude API** : clé API Anthropic et modèle, stockés **uniquement dans ce navigateur**. Nécessaires pour extraire les critères des offres.
- **Données** :
  - **Exporter** : télécharge un fichier JSON avec tout (bibliothèque, CV, offres). **Fais-le régulièrement** : c'est ta seule sauvegarde.
  - **Importer** : **remplace toutes les données** par celles du fichier (une confirmation est demandée).
  - **Importer un patch** : applique un fichier produit par l'agent (voir [§9](#étape-4--relire-et-importer-le-patch)). N'ajoute que des données, ne remplace rien.

Les exports et les patchs contiennent des données personnelles : range-les dans `.ats/` à la racine du projet (ignoré par git).

---

## 9. L'agent : générer un CV pour une offre

L'agent est un ensemble de **trois skills Claude Code** (dans `.claude/skills/`). Ils travaillent sur un **export** de tes données et produisent des fichiers que tu relis ; ils ne modifient jamais ta base directement.

| Skill | À quoi ça sert | Comment l'appeler dans Claude Code |
|---|---|---|
| `cv-dossier` | Entretien pour étoffer le dossier d'une expérience. | « étoffer une expérience », « remplir le dossier de exp-1 » |
| `cv-ats-build` | Écrit des variantes ciblées et un nouveau CV pour une offre, dans un patch. | « générer un CV pour l'offre … », « adapter mon CV à cette offre » |
| `cv-ats-evaluate` | Note un CV pour une offre : score de l'app + 5 recruteurs simulés. | « évaluer mon CV pour cette offre », « évaluer le patch » |

### Vue d'ensemble

```text
App                                Claude Code
───                                ───────────
Dossiers remplis  ───┐
Offre + critères  ───┼─ Exporter ─► .ats/export.json
                     │                   │
                     │             cv-ats-build
                     │               (score, corrige, 3 tours max,
                     │                puis cv-ats-evaluate)
                     │                   │
Importer un patch ◄──┴───────────── .ats/patches/<date>-<offre>.json
   │
Revue → Appliquer → Ouvrir le CV → vérifier 1 page → Imprimer
```

### Étape 1 — Étoffer les dossiers (`cv-dossier`)

À faire une fois par expérience, puis à compléter de temps en temps.

1. Exporter (Réglages → **Exporter**) et copier le fichier dans `.ats/`, par ex. `.ats/export-2026-12-06.json`.
2. Dans Claude Code : « étoffer une expérience » (préciser l'export, et l'expérience si tu sais laquelle).
3. Claude liste les expériences (avec / sans dossier), lit les variantes existantes, puis te pose **une question à la fois** : contexte, rôle, chaque projet (problème, ce que tu as fait toi-même, stack, résultat), technos, chiffres, ce qu'il ne faut pas dire.
4. Il rend un dossier Markdown. Le coller dans **Bibliothèque → l'expérience → Dossier (non imprimé)**.

Conseils :
- Donne des chiffres quand tu les as (volumes, délais, utilisateurs, gains). Si tu ne sais pas, dis-le : Claude notera l'effet visible (mise en production, adoption) plutôt qu'un chiffre inventé.
- Remplis **« À ne pas dire »** (noms de clients, projets confidentiels) : l'agent le respecte.
- Commence par les expériences récentes : ce sont celles qui rapportent le plus de points.

### Étape 2 — Préparer l'offre

Dans l'app : **Nouvelle offre** → coller le texte → **Extraire les critères** → corriger libellés, synonymes et importances. Puis **réexporter** (l'export doit contenir l'offre, ses critères et les derniers dossiers).

### Étape 3 — Lancer la génération (`cv-ats-build`)

Dans Claude Code, par exemple :

> Génère un CV pour l'offre « Développeur React Senior » à partir de `.ats/export-2026-12-06.json`, en partant de mon CV principal.

L'agent :

1. **Lit** l'export, l'offre, les critères et calcule le score « avant » du CV de départ.
2. Construit une **matrice critère × preuve** : pour chaque critère, quelle expérience le prouve, citation à l'appui. Un critère sans preuve **n'est écrit nulle part** ; il est signalé dans la note. Il peut te montrer la matrice s'il a un doute.
3. **Compose** un CV une colonne, sans photo, dans la langue de l'offre : expériences (récentes d'abord), compétences, savoir-être si utile, formation, langues ; environ 550 mots maximum.
4. **Rédige** de nouvelles variantes (`ats-…`) : une accroche dont le titre reprend celui de l'offre (si c'est honnête), les expériences pertinentes réécrites, les compétences réordonnées et filtrées. Les autres entrées gardent leurs variantes existantes. Tout est écrit en français **et** en anglais.
5. **Score et corrige** avec le CLI, **3 tours au plus**, puis relit le CV en texte brut et lance `cv-ats-evaluate` une fois.
6. **Livre** le patch dans `.ats/patches/<AAAA-MM-JJ>-<offre>.json`, avec une note : scores avant/après, moyenne des recruteurs, critères non couverts et pourquoi, points à vérifier.

### Étape 4 — Relire et importer le patch

Réglages → **Importer un patch** → choisir le fichier. L'écran **Revue du patch** montre :

- les textes ajoutés (accroche, variantes d'expériences et de compétences) ;
- le CV qui sera créé et l'offre à laquelle il est lié ;
- la note de l'agent ;
- un avertissement si une variante réutilisée a été **modifiée depuis l'export** (le CV utilisera ta version actuelle, pas celle que l'agent a lue).

**Appliquer** → toast « Patch appliqué » → **Ouvrir le CV**.

Le patch est **tout ou rien** : s'il contient une incohérence (id déjà existant, entrée inconnue…), il est refusé en entier et rien n'est écrit. Il **n'ajoute que** des données : tes variantes et CV existants ne sont jamais modifiés. Les éléments ajoutés sont nommés `ATS · <titre de l'offre> · <date>` ; tu peux les retoucher ou les supprimer comme n'importe quelle variante.

### Étape 5 — Vérifier dans l'app

- Le CV **tient sur une page** ? (le script compte les mots mais ne peut pas mesurer le rendu ; seule l'app affiche « Le CV dépasse une page »).
- Le score du panneau ATS correspond à celui de la note.
- Relis les points listés « à vérifier » dans la note (intitulés complétés, formulations).
- Imprime.

### Évaluer un CV (`cv-ats-evaluate`)

Utilisable seul, sur n'importe quel CV lié (ou non) à une offre, ou sur un patch avant import :

> Évalue mon CV « Principal » pour l'offre « Développeur React Senior » avec `.ats/export-2026-12-06.json`.

Elle combine deux mesures :

1. **Le score déterministe** de l'app, plus la similarité TF-IDF entre l'offre et le CV (indicative, hors score), le nombre de mots et de lignes.
2. **Cinq recruteurs simulés**, indépendants et lancés en parallèle, qui lisent le CV en texte brut comme pour un premier tri. Chacun donne une note sur 100, le statut de chaque critère obligatoire (prouvé / mentionné / absent, avec citation), les signaux négatifs et 3 améliorations.

Le rapport donne la **moyenne, l'écart-type, le min et le max** des notes, l'accord par critère (« React : prouvé 5/5 »), les remarques qui reviennent. Un écart-type supérieur à 10 signale une évaluation instable (les juges ne sont pas d'accord : relancer ou regarder pourquoi).

Lire les deux ensemble : un critère « trouvé » par le score mais « mentionné » seulement par les recruteurs est un mot-clé sans preuve ; il faut l'ancrer dans une puce d'expérience.

## 10. Le CLI `npm run ats`

Les skills s'appuient sur ce script, qui utilise exactement le même code de score que l'app. Tu peux l'utiliser directement :

```bash
npm run ats -- list  .ats/export.json
npm run ats -- text  .ats/export.json --cv <cvId> [--patch <patch.json>]
npm run ats -- score .ats/export.json --cv <cvId> --offer <offerId> [--patch <patch.json>]
npm run ats -- hash  .ats/export.json --entry <entryId|headline> --variant <variantId>
```

| Commande | Sortie |
|---|---|
| `list` | Les CV, les offres (avec leur nombre de critères) et les expériences (avec ou sans dossier). |
| `text` | Le CV en texte brut, dans l'ordre où un parseur le lit. |
| `score` | Le rapport ATS en JSON (`score`, `keywordScore`, `capped`, `issues`, `results`, `suggestions`, `hints`) plus `similarity`, `words`, `lines`. |
| `hash` | L'empreinte d'une variante existante, utilisée par les patchs pour détecter une modification depuis l'export. |

Avec `--patch`, le patch est validé puis appliqué **en mémoire** : l'export n'est jamais modifié. Un patch invalide fait échouer la commande avec la liste des erreurs.

## 11. Bien rédiger : les règles que suit l'agent

Ces règles (détaillées dans `.claude/skills/cv-ats-build/references/redaction.md`) valent aussi quand tu écris toi-même une variante.

**Ce qu'on ne fait jamais**
- Inventer une mission, un chiffre, une techno, un client, une date ou un résultat.
- Les superlatifs creux (« expert reconnu », « solutions innovantes », « passionné »).
- Les qualités auto-déclarées dans le texte (« rigoureux », « force de proposition ») : on les montre par une action.
- Bourrer de mots-clés, cacher du texte, lister des mots-clés hors contexte.

**Une expérience**
- **Contexte** : une phrase (entreprise, secteur, périmètre).
- **Puces** : 3 à 5 pour les deux expériences les plus pertinentes, 1 à 3 pour les autres ; 2 lignes et ~25 mots maximum chacune.
- **Description** laissée vide (sinon elle masque contexte et puces).
- **Technologies** : celles de l'offre d'abord, uniquement celles réellement utilisées sur ce poste.

**Une puce**
- Commence par l'action : en français nominalisée (« Conception… », « Migration… », « Mise en place… »), en anglais un verbe au passé (« Designed… », « Migrated… »).
- Puis le périmètre (quoi, pour qui, avec quoi), puis le résultat : un chiffre du dossier, sinon l'effet visible (mis en production, adopté par…, problème supprimé).
- Structures variées ; pas plus de la moitié des puces chiffrées.

Exemple :

> Avant : « Conception, architecture et développement d'application web et de composants sur-mesure pour SharePoint Online, afin de répondre aux besoins variés de grandes entreprises du secteur aéronautique et automobile. »
>
> Après : « Développement en React et TypeScript d'applications et de composants SharePoint Online pour des grands comptes de l'aéronautique et de l'automobile, de l'architecture à la mise en production. »

**Mots-clés**
- Le **terme exact de l'offre**, une fois, dans la puce qui le prouve.
- Sigle et forme longue à la première occurrence : « intégration continue (CI/CD) ».
- Une compétence clé doit apparaître dans une **expérience récente** si une expérience récente la prouve, pas seulement dans la liste de compétences.

**Accroche**
- Titre : celui de l'offre, nettoyé (sans H/F, contrat, lieu), si c'est honnête ; sinon ton intitulé réel le plus proche.
- Introduction : 2 à 3 phrases factuelles, avec `{{years}}` pour les années d'expérience.

**Longueur** : environ 550 mots imprimés maximum pour tenir une page en une colonne.

## 12. Dépannage

| Symptôme | Cause / solution |
|---|---|
| « Aucune clé API configurée » à l'extraction | Renseigner la clé dans Réglages → Claude API. |
| « Clé API refusée » | Clé invalide ou révoquée : la remplacer. |
| Le panneau Score ATS n'apparaît pas | Le CV n'est lié à aucune offre (Réglages du CV → Offre liée). |
| « Aucun critère extrait pour cette offre » | Ouvrir l'offre et lancer **Extraire les critères**. |
| L'agent s'arrête : « l'offre n'a pas de critères » | Extraire les critères dans l'app, puis réexporter. |
| « Échec de l'import du patch » | Le patch contient une incohérence (souvent : il a été généré sur un ancien export, ou déjà importé). Réexporter et relancer la génération. |
| Avertissement « variante modifiée depuis l'export » dans la revue | Tu as changé une variante réutilisée par le CV après l'export. Sans gravité : le CV utilisera ta version actuelle ; relance l'agent si tu veux qu'il en tienne compte. |
| Un critère reste à 0 alors que tu as cette compétence | Il n'est écrit dans aucun dossier ni variante : compléter le dossier (`cv-dossier`), réexporter, régénérer. Vérifier aussi ses synonymes dans l'offre. |
| Le CV généré dépasse une page | Retirer une expérience ancienne non pertinente ou choisir une variante plus courte dans la composition, ou demander à l'agent un CV plus court. |
