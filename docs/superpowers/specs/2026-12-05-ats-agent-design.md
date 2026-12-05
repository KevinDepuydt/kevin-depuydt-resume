# Génération de CV optimisés ATS par agent — design

Date : 2026-12-05 · Statut : à valider par Kevin (les points marqués *mon choix* sont des propositions de Claude)

## Intention

Pouvoir produire, pour une offre d'emploi donnée, un CV qui obtient le meilleur score ATS possible **sans mentir ni bourrer de mots-clés**, en laissant un agent (Claude Code) réécrire des variantes de textes à partir d'une matière détaillée sur chaque expérience. Trois volets :

1. **Score déterministe enrichi** dans l'app (`src/core/ats/`), à partir de ce que la recherche dit des ATS réels.
2. **Évaluation statistique** par une skill : plusieurs évaluations indépendantes par Claude « recruteur » avec moyenne et écart, plus un indicateur de similarité lexicale.
3. **Agent de composition** : une skill qui écrit des variantes (titre/accroche, expériences), compose le CV, le score, itère, et livre un patch que l'app importe après revue.

Préalable : **étoffer les expériences** avec un « dossier » non imprimé, source de vérité dans laquelle l'agent pioche.

## Ce que dit la recherche (résumé, sources dans la conversation du 2026-12-05)

- Les ATS du marché (Workday, Greenhouse, Lever, Taleo) parsent surtout le CV en champs ; le tri vient des questions éliminatoires et des recherches de recruteurs par mots-clés exacts (Taleo très littéral, peu de synonymes).
- Titre du CV = titre de l'offre : signal le plus documenté (Jobscan, 2,5 M de candidatures : taux d'entretien ×10,6 ; source unique et commerciale).
- Récence : les parseurs (Textkernel) datent une compétence par le poste où elle apparaît ; une compétence seulement listée n'a pas de date.
- Hard skills > titre > soft skills (ordre Jobscan) ; un terme fréquent dans l'offre pèse plus.
- Parsing : une colonne, titres de sections standards, pas d'en-têtes/pieds de page, PDF texte.
- Le bourrage de mots-clés et le texte caché sont détectés (Greenhouse, outils LLM qui cherchent la preuve en contexte).
- Rédaction : 3–5 puces par poste, 1–2 lignes chacune, verbe d'action + périmètre + résultat mesuré (formule XYZ/CAR) ; éviter l'effet « formule mécanique » sur toutes les puces.

## Objectifs

- Un champ dossier par expérience, éditable dans la bibliothèque, exporté/importé.
- De nouvelles règles déterministes dans `scoreCv`, visibles dans `AtsPanel`.
- Un script en ligne de commande qui calcule le rapport ATS d'un CV à partir d'un fichier d'export (même code que l'app).
- Trois skills Claude Code dans le dépôt : enrichir un dossier, évaluer un CV, construire un CV pour une offre.
- Un import en **fusion** d'un fichier patch, avec écran de revue.

## Non-objectifs

- Agent intégré à l'app (appel API depuis le navigateur) : écarté pour l'instant (approche B).
- Similarité par embeddings / modèle local.
- Imitation d'un ATS précis (pas de « score Workday »).

## Anti-objectifs (échec même si ça marche)

- L'agent invente une mission, un chiffre, une techno, un client ou une date absents du dossier.
- Le CV obtenu est un empilement de mots-clés (score haut, lecture humaine mauvaise).
- Une génération écrase ou modifie une variante, un CV ou un dossier existants.
- L'import d'un patch efface des données (comme le fait `importAll`).

## Approches considérées

- **A. Skills Claude Code + script CLI + import de patch (retenue).** Tout le travail d'agent se fait dans Claude Code sur un export JSON ; l'app ne fait que fusionner un patch après revue. Pas de coût API par appel, règles de rédaction faciles à faire évoluer (Markdown), peu d'UI.
- **B. Agent dans l'app** (boucle tool-use via `@anthropic-ai/sdk` dans le navigateur). Tout dans l'UI, mais coût API, règles enfouies dans le code, évaluation répétée coûteuse, UI lourde. Écartée.
- **C. A puis B** réutilisant les mêmes règles. Possible plus tard si A convient.

Choix de Kevin : **A**.

## Décisions de Kevin

- L'agent **peut réécrire** des variantes (pas seulement sélectionner).
- La skill de construction contient les règles de rédaction d'une expérience : format, ce qu'il faut dire, comment tourner le texte.
- Les expériences sont étoffées pour que l'agent résume / sélectionne les parties pertinentes pour l'offre.

## Design

### 1. Dossier d'expérience

- Modèle : `Entry.dossier?: string` (Markdown libre, non localisé, non imprimé). Applicable à tout `kind`, l'UI ne l'affiche que pour `experience` (et `education`). *(mon choix : un seul texte, en français, plutôt que `Localized` — c'est de la matière brute, l'agent traduit.)*
- Structure recommandée (gabarit proposé dans l'éditeur quand le champ est vide, et dans la skill d'enrichissement) :
  - Contexte : entreprise, secteur, taille, équipe, clients.
  - Rôle et périmètre : responsabilités, autonomie, encadrement.
  - Projets / missions : un sous-titre par projet — problème, ce que j'ai fait, stack, résultat (chiffres si connus, sinon ordre de grandeur ou effet visible).
  - Technologies et méthodes (liste exhaustive, avec le niveau d'usage).
  - Réalisations chiffrées vérifiables.
  - À ne pas dire (confidentialité, noms de clients).
- UI : dans `EntryEditor`, un champ multiligne « Dossier (non imprimé) » au niveau de l'entrée (pas de la variante), sauvegarde au blur via `updateEntry`.
- `exchange.ts` : `dossier` optionnel dans le schéma `entry` ; `SCHEMA_VERSION` inchangé (champ optionnel rétrocompatible).
- Le seed n'est pas modifié.

### 2. Score déterministe enrichi (`src/core/ats/`)

Ajouts au barème (tests unitaires pour chacun ; constantes exportées comme `WEIGHTS`/`PENALTIES`). *(mes choix de valeurs, à ajuster)* :

1. **Titre** : le titre de l'offre est d'abord nettoyé de façon déterministe (`cleanOfferTitle`) : suppression des marqueurs de genre (`H/F`, `F/H`, `(H/F)`, `M/F`, `F/M`, `h/f`…), du contenu entre parenthèses ou crochets, et de tout ce qui suit le premier séparateur ` - `, ` – `, ` — `, ` | ` ou `, ` (contrat, lieu, télétravail). Si ce titre nettoyé (normalisé, mots vides retirés) n'est pas couvert par le titre de l'accroche — tous ses mots significatifs présents — issue `titleMismatch`, pénalité 5. Une suggestion de variante d'accroche est proposée si une variante existante le couvre : `Suggestion` devient une union (`{ type: 'entry', … }` | `{ type: 'headline', variantId }`) et `AtsPanel` applique la seconde en changeant `cv.headlineVariantId`. Le CLI sort le rapport complet, suggestions comprises.
2. **Récence** : le crédit « expérience » vaut 1 si le critère apparaît dans une expérience dont la fin est dans les 5 dernières années (ou en cours), 0,8 sinon. Les dates viennent du champ `date` de la variante (formats `MM/YYYY - MM/YYYY`, `MM/YYYY - Aujourd'hui|Today`, `YYYY - YYYY`) ; date non lisible → considérée récente (pas de pénalité sur une donnée qu'on ne sait pas lire). La date de référence est passée en entrée (`now`) pour garder `scoreCv` pur et testable.
3. **Critère requis absent** : si au moins un critère `required` a un crédit 0, le score final est plafonné à 75 (analogue des questions éliminatoires). Issue `requiredMissing` (avec la liste).
4. **Bourrage** : on ne compte que la **prose** — introduction de l'accroche et, pour les expériences, `description`, `context`, `details` imprimés. Les lignes `technologies`, les intitulés et les sections compétences sont exclus (lister une techno par poste est normal). Un terme d'un critère (label ou synonyme, occurrences comptées) présent plus de 3 fois dans cette prose → issue `keywordStuffing` (avec les termes), pénalité 5. Séparément, si les sections `skill` imprimées totalisent plus de 50 éléments (libellés découpés sur `,` `;` `/` et retours à la ligne) → même issue. Calibrage : le CV par défaut issu du seed ne doit **pas** déclencher la règle (test de non-régression sur `seed.json`).
5. **Indicateurs de qualité (sans pénalité, affichés comme conseils)** : part des puces d'expérience contenant un chiffre ; sigles dont la forme longue n'apparaît jamais (et inversement) pour les critères qui ont les deux dans `label`/`synonyms`.

`AtsReport` gagne `issues` étendus et un champ `hints` pour le point 5. `AtsPanel` affiche les nouveaux messages (copie française).

### 3. Script CLI `npm run ats`

- `scripts/ats.ts` (tsx), réutilise `core/` (aucune dépendance DOM ; `parse` d'`exchange.ts` doit fonctionner sous Node — si `Blob`/`atob` posent problème, ignorer la photo côté CLI).
- Commandes :
  - `npm run ats -- score <export.json> --cv <id> --offer <id> [--patch <patch.json>]` → rapport JSON (`AtsReport` + similarité lexicale) sur stdout. Avec `--patch`, le patch est appliqué en mémoire avant le calcul (l'agent score son brouillon sans toucher l'export).
  - `npm run ats -- text <export.json> --cv <id> [--patch …]` → le CV en texte brut dans l'ordre de lecture (ce que voit un parseur).
  - `npm run ats -- list <export.json>` → CV, offres (avec ou sans critères), expériences (avec ou sans dossier).
- Similarité lexicale : cosinus TF-IDF entre texte de l'offre et texte imprimé du CV (tokenisation `normalize`, mots vides fr/en), indicatif, hors score.
- Débordement d'une page : non calculable sans DOM. Le CLI donne un **nombre de mots et de lignes estimé** ; l'agent respecte un budget de longueur (§5) et la vérification finale se fait dans l'app.

### 4. Format patch et import en fusion

```jsonc
{
  "kind": "cv-factory-patch",
  "schemaVersion": 1,
  "createdAt": "…",
  "offerId": "…",
  "note": "résumé de l'agent : choix, scores",
  "headlineVariants": [ /* Variant, ids neufs */ ],
  "entryVariants": [ { "entryId": "…", "variant": { /* Variant, id neuf */ } } ],
  "cvs": [ /* Cv neuf, offerId renseigné */ ]
}
```

- Le patch porte aussi `base: { exportedAt, variantHashes: { "<entryId>/<variantId>": "<hash du contenu>" } }` pour chaque variante existante que le CV du patch réutilise. À l'import, si un hash ne correspond plus au contenu en base, l'écran de revue affiche un avertissement (« modifiée depuis l'export, le score de l'agent ne la reflète plus ») sans bloquer.
- Kinds autorisés dans `entryVariants` : `experience`, `skill`, `softSkill`. Les autres kinds sont rejetés par le validateur.
- Règles : uniquement des **ajouts** (ids neufs, préfixe `ats-`), noms de variantes `ATS · <titre offre> · <date>`. Toute référence à un id inconnu ou un id déjà existant rejette le patch entier (validation zod dans `core/exchange.ts` ou un nouveau `core/patch.ts`, pur).
- App : dans la page paramètres, « Importer un patch ». Écran de revue (dialog) : liste des variantes ajoutées (texte complet, langue du CV), CV créé, note de l'agent ; boutons « Appliquer » / « Annuler ». Application dans une seule transaction Dexie. Après application, lien vers la page de composition du nouveau CV.
- L'agent ne modifie jamais un dossier : s'il manque de matière, il le dit dans la note.

### 5. Skills (dans `.claude/skills/` du dépôt)

Toutes en français, avec une référence commune `.claude/skills/cv-ats-build/references/redaction.md`.

**`cv-dossier`** — étoffer une expérience. Entrées : export, id d'expérience. Mène un entretien avec Kevin (questions par projet : problème, action, stack, résultat, chiffres), produit le dossier au gabarit §1, que Kevin colle dans l'app (pas de patch de dossier — *mon choix pour garder le dossier sous sa main ; un ajout `entryDossiers` au patch reste possible plus tard*).

**`cv-ats-evaluate`** — évaluation statistique. Entrées : export, cv, offre, patch optionnel.
- Lance `npm run ats -- score` et `text`.
- Lance N = 5 évaluations indépendantes (sous-agents, même grille, sans voir les autres) : rôle de recruteur tech qui fait un premier tri ; sortie JSON : note 0–100, pour chaque critère requis « prouvé / mentionné / absent » avec citation, signaux négatifs (bourrage, flou, incohérences de dates), 3 améliorations.
- Rapport : moyenne, écart-type, min/max de la note, accord par critère (x/5), score déterministe, similarité TF-IDF. Un écart-type > 10 est signalé comme évaluation instable.

**`cv-ats-build`** — l'agent de composition. Entrées : export, offre (avec critères extraits dans l'app ; sinon arrêt avec message), CV de départ optionnel.
1. `list` + lecture de l'offre, des critères, des dossiers et variantes existantes.
2. Matrice critère × preuve : pour chaque critère, quelles expériences le prouvent (dossier ou variantes). Critère sans preuve → **ne pas l'écrire**, le noter dans la note du patch.
3. Choix des sections et des entrées (template `one-column`, langue de l'offre).
4. Rédaction des variantes selon `redaction.md` : accroche (titre = titre nettoyé de l'offre si c'est honnête, introduction 2–3 phrases) ; expériences pertinentes réécrites en nouvelles variantes. Les autres : variante existante réutilisée telle quelle si elle tient dans le budget ; sinon une variante courte `ats-` (contexte + 1 puce) n'est créée que si aucune variante courte existante ne convient ; une expérience ancienne et sans lien avec l'offre peut être retirée du CV si le budget l'exige. Compétences : une variante `skill`/`softSkill` peut réordonner et filtrer les éléments, en ajoutant uniquement des termes présents dans une variante existante ou un dossier.
5. Écrit le patch, puis boucle : `score` → corriger → `cv-ats-evaluate` (au moins à la fin). Arrêt quand le score déterministe ne progresse plus et que la moyenne de l'évaluation ne baisse pas, max 3 tours.
6. Livre le patch dans `.ats/patches/<date>-<offre>.json` (dossier ignoré par git) avec la note : scores avant/après, critères non couverts et pourquoi, points à vérifier par Kevin.

**`redaction.md`** — règles de rédaction d'une expérience :
- Format imprimé : `title` (intitulé réel, éventuellement complété par le libellé de l'offre si équivalent), `technologies` (ordre : celles de l'offre d'abord, uniquement réellement utilisées), `description` vide, `context` 1 phrase (entreprise, secteur, périmètre), `details` 3–5 puces pour les 2 expériences les plus pertinentes, 1–3 pour les autres, ≤ 2 lignes / ~25 mots chacune.
- Puce : verbe d'action au début (au passé composé nominalisé en français — « Conception… », « Mise en place… » — cohérent avec l'existant ; verbe au passé en anglais), périmètre précis, résultat (chiffre du dossier, sinon effet visible). Varier les structures, pas plus de la moitié des puces chiffrées artificiellement.
- Mots-clés : reprendre le **terme exact de l'offre** quand l'expérience le justifie, une fois en contexte (pas de répétition) ; sigle + forme longue à la première occurrence.
- Interdits : faits absents du dossier, superlatifs creux, soft skills auto-déclarées (les montrer par une action), texte caché.
- Les deux langues sont remplies (langue du CV d'abord, traduction ensuite).
- Budget de longueur : CV entier ≤ ~550 mots imprimés pour tenir une page en `one-column` (à calibrer avec l'existant).

## Contraintes

- `src/core/` reste pur (pas de DOM, Dexie, React). Le CLI n'importe que `core/` et `helpers/`.
- Pas de backend. Les skills tournent dans Claude Code sur le poste de Kevin.
- Copie UI en français, code et commentaires en anglais ; conventions de `CLAUDE.md`.
- Les fichiers d'export et de patch contiennent des données personnelles : `.ats/` dans `.gitignore`.

## Laissé au constructeur

- Découpage exact des fichiers dans `src/core/ats/` (dates, stuffing, hints).
- Libellés exacts des messages dans `AtsPanel` et de l'écran de revue.
- Forme du parseur d'arguments du CLI.
- Calibrage du budget de mots (mesurer les CV existants).
