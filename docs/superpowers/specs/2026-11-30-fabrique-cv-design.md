# Fabrique à CV — document de conception

Date : 2026-11-30 · Statut : validé

## Intention

Le projet est aujourd'hui un CV unique (CRA + styled-components + i18next) dont le contenu vit dans `src/i18n/translations/{en,fr}.json`, rendu en page A4 et exporté en PDF via l'impression du navigateur.

On veut en faire une **fabrique à CV personnelle** : renseigner une fois tout le profil (expériences, compétences, formations…), avec plusieurs formulations possibles par entrée, puis composer autant de CV que nécessaire en choisissant quoi mettre en avant. Un **score ATS** mesure l'adéquation d'un CV à une offre donnée et guide son amélioration. À terme, un **agent** générera le CV maximisant ce score (hors périmètre ici, mais le modèle et le score sont conçus pour lui).

## Objectifs

1. Migrer vers Vite + React + TypeScript sans régression du rendu imprimé.
2. Modèle de données structuré : profil, entrées réutilisables avec variantes de texte FR/EN, CV composés.
3. Stockage local IndexedDB, import/export JSON.
4. Éditeur : gestion des entrées/variantes, composition de CV (sélection, ordre, variante par entrée, langue, thème, gabarit).
5. Deux gabarits : l'actuel (deux colonnes, sidebar sombre) et un gabarit **ATS-friendly une colonne**.
6. Score ATS par offre : critères extraits par Claude une fois par offre, puis score calculé localement et de façon déterministe, avec vérifications de structure et suggestions.

## Non-objectifs

- Multi-utilisateur, comptes, backend, synchronisation cloud.
- L'agent de génération automatique (étape suivante, conçu après).
- Génération PDF côté code : l'export reste l'impression navigateur (cmd+P).
- Parsing de CV existants (PDF/Word) en entrée.

## Anti-objectifs (échec même si « ça marche »)

- Le CV imprimé actuel se dégrade (mise en page, couleurs de sidebar, pagination A4).
- Perte de données : un vidage du navigateur ne doit jamais être irrécupérable (d'où export + seed versionné dans le repo).
- Un score ATS non reproductible : le même CV face à la même offre doit toujours donner le même score.
- Un score qu'on « gagne » en bourrant de mots-clés illisibles (la pondération doit valoriser les mots-clés en contexte d'expérience, pas leur répétition).

## Contraintes

- Usage personnel unique, app 100 % statique.
- Données dans IndexedDB ; clé API Claude saisie par l'utilisateur et stockée localement (appel direct depuis le navigateur, acceptable car usage personnel).
- Bilingue FR/EN au niveau du contenu.
- Conventions actuelles conservées : imports absolus depuis `src/`, composants fonction, paires `Name.tsx` + `Name.styled.ts`.

## Approches envisagées

| Approche | Résumé | Compromis |
|---|---|---|
| **A. Migration sur place, par étapes (retenue)** | CRA→Vite+TS à rendu identique, puis modèle + IndexedDB, puis éditeur + gabarit une colonne, puis ATS. Cœur métier en TS pur dans `src/core/`. | Un CV fonctionnel à chaque étape ; transition un peu plus longue qu'une réécriture. |
| B. Réécriture dans un nouveau projet Vite | Repartir de zéro, porter les composants utiles. | Archi propre d'emblée, mais rien d'utilisable avant la fin et risque de perdre les réglages d'impression. |
| C. Monorepo avec paquet `core` séparé | Modèle et score dans un paquet, app à part. | Utile seulement si l'agent tourne hors navigateur ; prématuré, et A permet d'extraire `src/core/` plus tard. |

Choix de Kevin : **A**.

## Décisions prises avec Kevin

- Usage personnel uniquement ; stockage IndexedDB ; import/export prévus.
- Stack : Vite + React + TypeScript.
- Adaptation d'un CV = sélection/ordre **et** variantes de texte par entrée (option B du modèle).
- Score ATS hybride : extraction des critères par Claude, calcul local déterministe.
- Ajout d'un gabarit ATS-friendly une colonne.

## Conception

### Étape 1 — Migration Vite + React + TS

- Remplacer `react-scripts` par Vite ; `jsconfig.json` → `tsconfig.json` avec `baseUrl: "src"` et alias Vite équivalent.
- Convertir tous les fichiers en `.ts/.tsx` ; typer le thème (`DefaultTheme` de styled-components).
- Conserver styled-components, i18next, les thèmes existants, `global-styles` et les règles `@media print`.
- Tests : Vitest + Testing Library (remplace Jest de CRA).
- **Point de contrôle** : le rendu (écran et aperçu d'impression) est identique à l'actuel en FR et EN, avec chaque thème.

### Étape 2 — Modèle de données et stockage

Types (dans `src/core/model.ts`), indicatifs :

```ts
type Lang = 'fr' | 'en';
type Localized<T = string> = Record<Lang, T>;

interface Variant {               // une formulation d'une entrée
  id: string;
  name: string;                   // ex. "par défaut", "orientée IA"
  content: Localized<Record<string, string | string[]>>; // champs textuels selon le type
}

type EntryKind = 'experience' | 'skill' | 'softSkill' | 'education'
               | 'language' | 'hobby' | 'reference';

interface Entry {
  id: string;
  kind: EntryKind;
  facts: Record<string, string>;  // champs non traduits : dates, lieu, contact…
  variants: Variant[];            // au moins une
  tags?: string[];
}

interface Profile {
  name: string; photo?: Blob; contact: {...};
  headlines: Variant[];           // titre + introduction, variantes FR/EN
}

interface CvSection { kind: EntryKind; items: { entryId: string; variantId: string }[] }

interface Cv {
  id: string; name: string; lang: Lang; theme: string;
  template: 'two-columns' | 'one-column';
  headlineVariantId: string;
  sections: CvSection[];          // ordre des sections et des items
  offerId?: string;
  updatedAt: string;
}

interface JobOffer {
  id: string; title: string; company?: string; rawText: string;
  criteria?: AtsCriterion[];      // extrait par Claude, figé
  extractedAt?: string;
}
```

Champs par type (repris de l'existant) :
- experience — facts : `company, startDate, endDate, type, location` ; texte : `title, technologies, description, context, details[]`
- education — facts : `startDate, endDate, school, location` ; texte : `diploma, diplomaDetails`
- skill / softSkill / language / hobby — texte : `label`
- reference — facts : `name, contact` ; texte : `job`

L'interpolation `{{years}}` (via `getDeveloperActivityYears()`) reste supportée dans les textes au rendu.

**Stockage** : IndexedDB via Dexie (mon choix : API simple, versionnage de schéma). Tables `profile`, `entries`, `cvs`, `offers`, `settings`.

**Import/export** : un fichier JSON unique `{ schemaVersion, profile, entries, cvs, offers }`, photo en base64. Validation à l'import (zod, mon choix) ; import = remplacement complet après confirmation.

**Seed** : un script convertit les `en.json`/`fr.json` actuels en `src/data/seed.json` (versionné). Au premier lancement, base vide → chargement du seed. Les expériences `show: false` deviennent des entrées non sélectionnées du CV initial. Les références (masquées aujourd'hui) idem.

i18next ne sert plus qu'aux libellés d'interface et titres de sections.

### Étape 3 — Éditeur et gabarits

Routing (react-router, mon choix) :
- `/` — liste des CV (créer, dupliquer, supprimer, ouvrir).
- `/library` — bibliothèque : profil, entrées par type, variantes FR/EN.
- `/cv/:id` — composition : panneau gauche (sections, entrées cochables, drag & drop d'ordre, choix de variante, langue, thème, gabarit, offre liée) + aperçu A4 en direct à droite.
- `/cv/:id/print` — page A4 seule, sans UI, pour cmd+P.
- `/settings` — clé API Claude, import/export.

Gabarits :
- `two-columns` : rendu actuel, alimenté par le modèle au lieu de `t()`.
- `one-column` : flux linéaire, titres de section standards (« Expérience professionnelle », « Compétences », « Formation »…), texte réel (pas d'image porteuse d'information), pas de tableaux, coordonnées en texte en haut, dates au format uniforme.

Les règles `@media print` masquent toute l'UI d'édition (la route `/print` n'en a de toute façon pas).

### Étape 4 — Score ATS

**Offres** : saisie par copier-coller du texte de l'offre (`/offers`), rattachement à un ou plusieurs CV.

**Extraction (Claude, une fois par offre)** : appel à l'API Messages avec sortie structurée :

```ts
interface AtsCriterion {
  id: string;
  label: string;                  // "React"
  synonyms: string[];             // ["React.js", "ReactJS"]
  category: 'hardSkill' | 'softSkill' | 'title' | 'domain' | 'language' | 'education';
  importance: 'required' | 'preferred';
}
```

Le résultat est stocké sur l'offre et modifiable à la main (ajout, suppression, changement d'importance). Ré-extraction seulement sur demande explicite.

**Calcul local (`src/core/ats/`, TS pur, sans React)** :
- Le CV est rendu en texte brut par section, dans l'ordre de lecture du gabarit choisi.
- Correspondance d'un critère : label ou synonyme, insensible à la casse et aux accents, sur frontières de mot.
- Pondération : `required` > `preferred` ; un critère trouvé dans une expérience (en contexte) vaut plus qu'un critère seulement listé en compétences ; les occurrences multiples ne s'additionnent pas.
- Score mots-clés 0–100 = couverture pondérée.
- **Vérifications de structure** (pénalités / avertissements) : gabarit deux colonnes, titres de section non standards, coordonnées manquantes, langue du CV différente de celle de l'offre, CV dépassant une page.
- Sortie : score global, détail par critère (trouvé où / manquant), avertissements, et **suggestions** : pour chaque critère manquant, les entrées ou variantes de la bibliothèque qui le contiennent et qu'on pourrait activer.

Fonction pure `scoreCv(cv, library, offer): AtsReport`, pensée pour être appelée en boucle par le futur agent.

Affichage : panneau ATS dans la page de composition, recalculé en direct à chaque modification.

## Laissé au builder

- Choix précis des bibliothèques d'UI de l'éditeur (drag & drop, formulaires), dans le respect de styled-components.
- Barème exact des pondérations et pénalités (documenté et couvert par des tests).
- Modèle Claude et formulation du prompt d'extraction (utiliser le dernier modèle adapté, configurable dans les réglages).
- Détails de normalisation du texte (stemming léger ou non).

## Mes choix (à vérifier)

- Dexie pour IndexedDB, zod pour valider l'import, react-router pour les routes, Vitest pour les tests.
- Seed versionné dans le repo, généré depuis les JSON actuels.
- Import = remplacement complet (pas de fusion).
- Stockage de la clé API en local, appel direct navigateur → API Claude.
- Modifier un texte depuis la page de composition crée (ou modifie) une variante de l'entrée : il n'y a pas de texte « propre à un CV » hors variantes.
- Photo affichable ou non par CV (option `showPhoto`), activée par défaut dans les deux gabarits ; le logo lié au thème (Axiome) est conservé.
- Le dépassement d'une page est détecté en mesurant la hauteur rendue de l'aperçu A4.
