---
name: cv-ats-evaluate
description: Évalue un CV de Kevin face à une offre d'emploi avec le score ATS déterministe de l'app et cinq évaluations indépendantes de recruteurs simulés (sous-agents en parallèle), puis agrège moyenne, écart-type, min/max et accord par critère. À utiliser quand Kevin demande « évaluer mon CV pour cette offre », « noter ce CV », « que vaut ce CV pour l'offre », « évaluer le patch », « evaluate my resume for this job », « score this CV against the offer ». Appelée aussi par cv-ats-build en fin de boucle.
---

# Évaluer un CV pour une offre

> La même fonction existe dans l'app (bouton « Évaluer » du panneau ATS). Ce skill reste la manière de travailler sur un fichier d'export.

Deux mesures complémentaires :

- le **score déterministe** de l'app (même code que le panneau ATS), via le CLI ;
- une **évaluation statistique** : 5 recruteurs simulés, indépendants, qui lisent le CV en texte brut comme un premier tri.

Cette skill ne modifie rien : ni l'export, ni le patch.

## Entrées

- **Export** : chemin du fichier d'export (app → Réglages → « Exporter »). Le demander s'il manque ; recommander de le copier dans `.ats/` (ignoré par git).
- **`--cv <id>`** et **`--offer <id>`** : si Kevin ne les donne pas, lancer `npm run ats -- list <export>` et les lui faire choisir (une offre sans critères — `criteria: 0` — ne peut pas être scorée : lui demander de lancer l'extraction des critères dans l'app, page Offres, puis de réexporter).
- **Patch** (optionnel) : `--patch <fichier>` pour évaluer le CV d'un patch sans l'importer (le `--cv` est alors l'id `ats-…` du CV du patch).

## Étapes

### 1. Score déterministe et texte du CV

```bash
npm run ats -- score <export> --cv <cvId> --offer <offerId> [--patch <patch>]
npm run ats -- text <export> --cv <cvId> [--patch <patch>]
```

`score` sort un JSON : `score`, `keywordScore`, `capped` (plafond 75 appliqué car un critère requis manque), `issues` (`code`, `penalty`, `details`), `results` (par critère : `criterion`, `zones`, `credit`), `suggestions`, `headlineSuggestions`, `hints` (`quantified`, `acronyms`), `similarity` (cosinus TF-IDF offre/CV, indicatif), `words`, `lines`. Un avertissement sur stderr signale une variante modifiée depuis la base du patch.

`text` sort le CV en texte brut dans l'ordre de lecture d'un parseur.

Lire aussi dans l'export le texte de l'offre (`offers[].rawText`) et ses critères (`offers[].criteria` : `label`, `synonyms`, `importance`).

### 2. Cinq évaluations indépendantes, en parallèle

Lancer **5 sous-agents en parallèle** (outil Agent, un seul message avec 5 appels). Chaque sous-agent reçoit **uniquement** : le texte de l'offre, la liste des critères requis (labels), le texte brut du CV et la grille ci-dessous. Ne jamais lui donner le score déterministe, la similarité, les autres évaluations, ni le nom du fichier ou l'historique de la conversation. Ils ne lancent aucune commande et ne lisent aucun fichier.

Prompt de chaque sous-agent (identique pour les 5) :

```text
Tu es recruteur tech. Tu fais le premier tri des candidatures pour l'offre ci-dessous : tu lis
chaque CV une fois, vite, et tu décides s'il mérite un entretien. Tu ne connais pas le candidat.

Grille :
- note : 0 à 100, probabilité que tu retiennes ce CV pour un entretien.
- Pour chaque critère requis : « prouvé » (une expérience montre que le candidat l'a pratiqué,
  avec contexte), « mentionné » (le terme apparaît sans preuve : liste de compétences, accroche),
  « absent ». Donne la citation exacte du CV qui justifie ton statut (vide si absent).
- signaux_negatifs : bourrage de mots-clés, formulations floues ou creuses, soft skills
  auto-déclarées, incohérences de dates ou d'intitulés, CV trop long ou trop dense.
- ameliorations : exactement 3 changements concrets qui augmenteraient ta note, sans inventer
  d'expérience.

Réponds uniquement avec ce JSON, sans texte autour :
{"note": 0, "criteres": [{"label": "", "statut": "prouvé|mentionné|absent", "citation": ""}],
 "signaux_negatifs": [""], "ameliorations": ["", "", ""]}

=== OFFRE ===
<texte de l'offre>

=== CRITÈRES REQUIS ===
<un label par ligne>

=== CV ===
<sortie de npm run ats -- text>
```

Si une réponse n'est pas un JSON valide, relancer ce seul sous-agent une fois ; s'il échoue encore, calculer sur les réponses valides et le signaler (`n = 4/5`).

### 3. Agrégation (calculée ici, pas par un sous-agent)

- Note : **moyenne**, **écart-type** (population, arrondi à 1 décimale), **min**, **max**.
- **Accord par critère requis** : nombre de juges « prouvé » / « mentionné » / « absent » sur 5.
- Signaux négatifs et améliorations : regrouper ceux qui reviennent, avec leur fréquence (x/5).
- **Écart-type > 10** : signaler « évaluation instable » (les juges ne s'accordent pas ; relancer ou lire les écarts).

## Rapport à Kevin

Compact, en français :

```text
Score déterministe : 70/100 (mots-clés 80, plafonné à 75 : non) · similarité TF-IDF 0,21 · 512 mots, 41 lignes
Pénalités : titleMismatch −5, keywordStuffing −5 (React)
Conseils : 2/9 puces chiffrées ; sigle sans forme longue : CI/CD → « intégration continue »

Recruteurs (n = 5) : moyenne 72 · écart-type 6,3 · min 64 · max 80

| Critère requis       | Prouvé | Mentionné | Absent |
|----------------------|--------|-----------|--------|
| React                | 5/5    | 0/5       | 0/5    |
| Tests automatisés    | 1/5    | 2/5       | 2/5    |

Signaux négatifs récurrents : … (3/5)
Améliorations récurrentes : … (4/5)
```

Puis 2–3 lignes de lecture : où le score déterministe et les recruteurs divergent, et les critères à prouver en priorité. Ne jamais proposer d'ajouter un fait absent des dossiers ou des variantes.
