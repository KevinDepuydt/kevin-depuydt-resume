---
name: cv-ats-build
description: Construit pour Kevin un CV optimisé ATS pour une offre d'emploi, sans mentir ni bourrer de mots-clés, en écrivant de nouvelles variantes (accroche, expériences, compétences) tirées des dossiers et un nouveau CV dans un fichier patch que l'app importe après revue. À utiliser quand Kevin demande « générer un CV pour l'offre », « construire un CV ATS », « optimiser mon CV pour cette offre », « adapter mon CV à l'offre », « build a resume for this job », « tailor my CV to this offer », « generate an ATS CV ».
---

# Construire un CV ATS pour une offre

> La même fonction existe dans l'app (page Offres, « Générer un CV pour l'offre »). Ce skill reste la manière de travailler sur un fichier d'export.

Le travail se fait sur un **fichier d'export** ; le résultat est un **patch** (`.ats/patches/…`) que Kevin relit et applique dans l'app (Réglages → « Importer un patch »). La base de Kevin n'est jamais modifiée directement.

## Anti-objectifs : échec même si le score monte

- **Inventer** une mission, un chiffre, une techno, un client, une date ou un résultat absent des dossiers et des variantes existantes. Un critère sans preuve **n'est pas écrit** : il va dans la note.
- **Bourrer** de mots-clés : un terme une fois, en contexte ; un CV qui se lit mal est un échec même avec 100.
- **Texte caché** (mots blancs, minuscules, hors page) : interdit.
- **Modifier l'existant** : le patch n'ajoute que des ids neufs `ats-` ; jamais de modification d'une variante, d'un CV, d'une offre ou d'un dossier, jamais d'écriture dans le fichier d'export. Si un dossier manque de matière, le dire dans la note (et proposer la skill `cv-dossier`).

Règles de rédaction : lire **`references/redaction.md`** avant d'écrire la moindre variante.

## Entrées et préconditions

- **Export** : demander le chemin du fichier (app → Réglages → « Exporter ») ; recommander de le copier dans `.ats/` (ignoré par git, données personnelles), par exemple `.ats/export-2026-12-06.json`.
- **Offre** : son id (sinon la choisir avec Kevin dans `list`). **Si l'offre n'a pas de critères** (`criteria: 0` dans `list`), **s'arrêter** : « Extraire les critères dans l'app (Offres → l'offre → « Extraire les critères »), puis réexporter. »
- **CV de départ** (optionnel) : sert de référence « avant » et de point de départ pour le choix des sections ; à défaut, le CV le plus complet de `list`.

## Commandes (CLI, même code que l'app)

```bash
npm run ats -- list <export>                                              # CV, offres (nb de critères), expériences (dossier oui/non)
npm run ats -- text <export> --cv <id> [--patch <patch>]                  # CV en texte brut, ordre de lecture
npm run ats -- score <export> --cv <id> --offer <id> [--patch <patch>]    # rapport ATS JSON + similarity, words, lines
npm run ats -- hash <export> --entry <entryId|headline> --variant <id>    # hash d'une variante existante (base.variantHashes)
```

Avec `--patch`, le patch est validé puis appliqué en mémoire (l'export n'est pas touché) ; un patch invalide fait échouer la commande avec la liste des erreurs.

## Étapes

### 1. Lire

- `npm run ats -- list <export>`.
- Dans l'export : l'offre (`offers[]` : `title`, `rawText`, `lang`, `criteria[]` avec `label`, `synonyms`, `category`, `importance`), le profil (`profile.headlines`), chaque entrée (`entries[]` : `kind`, `facts`, `dossier`, `variants`).
- Score « avant » : `npm run ats -- score <export> --cv <cvDépart> --offer <offerId>`.

### 2. Matrice critère × preuve

Pour chaque critère (requis d'abord) : quelles expériences le **prouvent** (dossier ou variante existante, citation à l'appui), avec leur date. Un critère sans preuve n'est écrit nulle part ; il est listé dans la note avec la raison (« aucune mention dans les dossiers »). Montrer la matrice à Kevin avant de rédiger s'il y a un doute sur une preuve.

### 3. Composer le CV

- `template: "modern"` (« Moderne (ATS) », une colonne), `theme: "default"`, `showPhoto: false`.
- `lang` = `offer.lang` ; si absente, la langue du CV de départ.
- Sections, dans cet ordre : `experience`, `skill`, `softSkill` (si utile), `education`, `language`. Expériences de la plus récente à la plus ancienne.
- Budget : ≤ ~550 mots imprimés (vérifier avec `words` dans la sortie de `npm run ats -- score`). Une expérience ancienne et sans lien avec l'offre peut être retirée si le budget l'exige.

### 4. Rédiger les variantes (selon `references/redaction.md`)

- **Accroche** (`headlineVariants`) : `title` = titre nettoyé de l'offre (sans H/F, contrat, lieu, parenthèses) si c'est honnête ; `introduction` 2–3 phrases, `{{years}}` pour les années d'expérience.
- **Expériences pertinentes** : nouvelles variantes `ats-` réécrites (`description` vide, `context` + `details`), `date`/`type`/`location` recopiés de la variante existante.
- **Autres expériences** : variante existante réutilisée telle quelle si elle tient dans le budget ; sinon une variante courte `ats-` (contexte + 1 puce), seulement si aucune variante courte existante ne convient.
- **Compétences** : une variante `skill`/`softSkill` peut réordonner et filtrer les éléments de `label`, sans ajouter de terme absent d'une variante existante ou d'un dossier.
- Les deux langues (`fr`, `en`) sont toujours remplies, langue du CV d'abord.
- Seuls les kinds `experience`, `skill` et `softSkill` sont acceptés dans `entryVariants` ; `education`, `language`, etc. réutilisent leurs variantes existantes.

### 5. Écrire le patch, scorer, corriger (max 3 tours)

- Ids : préfixe `ats-` obligatoire (le patch est rejeté sinon) + UUID aléatoire (`node -e 'console.log(crypto.randomUUID())'`), un neuf pour chaque variante et pour le CV.
- Noms (variantes et CV) : `ATS · <titre offre> · <AAAA-MM-JJ>` (titre nettoyé de l'offre, date du jour).
- `base.exportedAt` = `exportedAt` de l'export ; `base.variantHashes` : une clé par **variante existante réutilisée** par le CV du patch — `<entryId>/<variantId>` pour une entrée, `headline/<variantId>` pour une accroche existante — avec la valeur de `npm run ats -- hash <export> --entry <entryId> --variant <variantId>` (`--entry headline` pour une accroche). Les variantes `ats-` du patch n'y figurent pas.
- Brouillon dans `.ats/patches/<AAAA-MM-JJ>-<slug-offre>.json` (slug : titre nettoyé de l'offre en minuscules, sans accents, mots séparés par `-`).
- Boucle : `npm run ats -- score <export> --cv <ats-cvId> --offer <offerId> --patch <patch>` → lire `issues` (`titleMismatch`, `requiredMissing`, `keywordStuffing`, `langMismatch`), `results` (crédit < 1), `hints` (puces chiffrées, sigles sans forme longue), `words` → corriger le patch → rescorer. **Au plus 3 tours** ; arrêter plus tôt dès que le score ne progresse plus. Ne jamais « corriger » un critère sans preuve.
- Relire le texte : `npm run ats -- text <export> --cv <ats-cvId> --patch <patch>` (doit se lire comme un CV humain).
- Puis lancer la skill **`cv-ats-evaluate`** une fois sur le patch (`--patch`). Si la moyenne des recruteurs signale un problème corrigible sans inventer (formulation floue, terme sans preuve en contexte), faire un dernier ajustement et rescorer.

### 6. Livrer

Le patch final reste dans `.ats/patches/<AAAA-MM-JJ>-<slug-offre>.json`. Son champ `note` (affiché dans l'écran de revue de l'app) et le message final à Kevin contiennent :

- scores **avant / après** : score déterministe (et mots-clés, plafond), moyenne ± écart-type des recruteurs, similarité ;
- **critères non couverts** et pourquoi (pas de preuve dans les dossiers, expérience trop ancienne, …) ;
- **points à vérifier** par Kevin : intitulés complétés, formulations à confirmer, dossiers à étoffer (`cv-dossier`), longueur à contrôler dans l'app (« Le CV dépasse une page »).

Rappeler la marche à suivre : Réglages → « Importer un patch » → revue → « Appliquer », puis ouvrir le CV créé.

## Format du patch (`src/core/patch.ts`)

Champs : `kind: "cv-factory-patch"`, `schemaVersion: 1`, `createdAt` (ISO), `offerId` (offre existante), `note`, `base: { exportedAt, variantHashes }`, `headlineVariants: Variant[]`, `entryVariants: { entryId, variant: Variant }[]`, `cvs: Cv[]`. Un `Variant` = `{ id, name, content: { fr: {…}, en: {…} } }`. Un `Cv` = `{ id, name, lang, theme, template, showPhoto, headlineVariantId, sections: [{ kind, items: [{ entryId, variantId }] }], offerId, updatedAt }`.

Règles de validation (le patch entier est rejeté sinon) : ids neufs préfixés `ats-`, jamais en double ni déjà existants ; `entryId` existants ; kinds `experience`/`skill`/`softSkill` seulement dans `entryVariants` ; le `kind` de chaque section de CV = celui de l'entrée référencée ; `cv.offerId` = `patch.offerId` ; chaque `headlineVariantId` et chaque `variantId` des sections existe dans l'export ou dans le patch.

Exemple complet (offre « Développeur React Senior (H/F) - CDI - Bordeaux », données du seed) :

```json
{
  "kind": "cv-factory-patch",
  "schemaVersion": 1,
  "createdAt": "2026-12-06T10:15:00.000Z",
  "offerId": "5d2f8a61-0c4b-4e8e-9a57-3b1f6c2d9e40",
  "note": "Score déterministe 38 → 69. Recruteurs : moyenne 74, écart-type 5,1. Non couvert : « Tests automatisés » (aucune preuve dans les dossiers). À vérifier : intitulé de exp-0 complété par « React ».",
  "base": {
    "exportedAt": "2026-12-06T09:58:12.000Z",
    "variantHashes": {
      "exp-1/exp-1-default": "08f24e84",
      "exp-3/exp-3-default": "d590ba26",
      "skill-0/skill-0-default": "d0446154",
      "edu-0/edu-0-default": "127c9a70",
      "language-0/language-0-default": "d9af72b3",
      "language-1/language-1-default": "84d58d0d"
    }
  },
  "headlineVariants": [
    {
      "id": "ats-715b509b-6145-4210-a9b0-c51cd5b65c0a",
      "name": "ATS · Développeur React Senior · 2026-12-06",
      "content": {
        "fr": {
          "title": "Développeur React Senior",
          "introduction": "Développeur front-end depuis {{years}} ans, je conçois des applications web en React et TypeScript, de l'architecture à la mise en production. Je travaille aujourd'hui sur SharePoint Online et l'écosystème M365 pour de grands comptes de l'aéronautique et de l'automobile."
        },
        "en": {
          "title": "Senior React Developer",
          "introduction": "Front-end developer for {{years}} years, I design web applications with React and TypeScript, from architecture to production. I currently work on SharePoint Online and the M365 ecosystem for large aerospace and automotive companies."
        }
      }
    }
  ],
  "entryVariants": [
    {
      "entryId": "exp-0",
      "variant": {
        "id": "ats-3ea8ee13-57e9-4a82-b6c2-00799b19fe8a",
        "name": "ATS · Développeur React Senior · 2026-12-06",
        "content": {
          "fr": {
            "title": "Développeur Front-end React Senior",
            "date": "07/2024 - Aujourd'hui",
            "type": "CDI",
            "location": "Bidart",
            "technologies": "React, TypeScript, SharePoint Framework (SPFx), SharePoint Online, services Azure, agents IA",
            "description": "",
            "context": "Applications web sur mesure dans SharePoint Online et l'écosystème M365.",
            "details": [
              "Développement en React et TypeScript d'applications et de composants SharePoint Online pour des grands comptes de l'aéronautique et de l'automobile, de l'architecture à la mise en production.",
              "Recherche et développement (R&D) sur un framework d'intelligence artificielle (IA) qui centralise la connaissance d'une organisation et la met à disposition de ses agents IA."
            ]
          },
          "en": {
            "title": "Senior React Front-end Engineer",
            "date": "07/2024 - Today",
            "type": "Permanent contract",
            "location": "Bidart, France",
            "technologies": "React, TypeScript, SharePoint Framework (SPFx), SharePoint Online, Azure services, AI agents",
            "description": "",
            "context": "Custom web applications in SharePoint Online and the M365 ecosystem.",
            "details": [
              "Built React and TypeScript applications and components for SharePoint Online for large aerospace and automotive companies, from architecture to production release.",
              "Carried out R&D on an artificial intelligence (AI) framework that centralizes an organization's knowledge and makes it available to its AI agents."
            ]
          }
        }
      }
    },
    {
      "entryId": "skill-1",
      "variant": {
        "id": "ats-bee4552b-36bd-4bdb-ab7c-ed2f0fe2eae7",
        "name": "ATS · Développeur React Senior · 2026-12-06",
        "content": {
          "fr": { "label": "Front-end : React, Next.js, a11y, HTML5/CSS3, Tailwind" },
          "en": { "label": "Front-end: React, Next.js, a11y, HTML5/CSS3, Tailwind" }
        }
      }
    }
  ],
  "cvs": [
    {
      "id": "ats-0623abe4-c367-4643-80d2-85310f6be0d5",
      "name": "ATS · Développeur React Senior · 2026-12-06",
      "lang": "fr",
      "theme": "default",
      "template": "modern",
      "showPhoto": false,
      "headlineVariantId": "ats-715b509b-6145-4210-a9b0-c51cd5b65c0a",
      "sections": [
        {
          "kind": "experience",
          "items": [
            { "entryId": "exp-0", "variantId": "ats-3ea8ee13-57e9-4a82-b6c2-00799b19fe8a" },
            { "entryId": "exp-1", "variantId": "exp-1-default" },
            { "entryId": "exp-3", "variantId": "exp-3-default" }
          ]
        },
        {
          "kind": "skill",
          "items": [
            { "entryId": "skill-0", "variantId": "skill-0-default" },
            { "entryId": "skill-1", "variantId": "ats-bee4552b-36bd-4bdb-ab7c-ed2f0fe2eae7" }
          ]
        },
        { "kind": "education", "items": [{ "entryId": "edu-0", "variantId": "edu-0-default" }] },
        {
          "kind": "language",
          "items": [
            { "entryId": "language-0", "variantId": "language-0-default" },
            { "entryId": "language-1", "variantId": "language-1-default" }
          ]
        }
      ],
      "offerId": "5d2f8a61-0c4b-4e8e-9a57-3b1f6c2d9e40",
      "updatedAt": "2026-12-06T10:15:00.000Z"
    }
  ]
}
```

Dans cet exemple : `exp-0` et `skill-1` reçoivent une variante `ats-` ; `exp-1`, `exp-3`, `skill-0`, `edu-0` et les langues sont réutilisés tels quels, d'où leurs hashes dans `base.variantHashes` ; l'accroche est neuve, donc pas de clé `headline/…`. Les ids, la date, l'`offerId` et les scores de la note sont à remplacer par les vrais. Les variantes ont été écrites avec les seules variantes du seed : « Tests automatisés » n'y figure pas, il n'est donc écrit nulle part.
