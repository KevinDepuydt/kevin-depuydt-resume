# Fabrique à CV — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** transformer le CV unique (CRA) en fabrique à CV personnelle (Vite + React + TS) avec bibliothèque d'entrées à variantes FR/EN, composition de CV, deux gabarits, stockage IndexedDB avec import/export, et score ATS par offre.

**Architecture :** migration sur place en 4 étapes, chacune laissant un CV imprimable. Le cœur métier (modèle, résolution d'un CV en texte affichable, sérialisation, score ATS) est en TS pur dans `src/core/`, sans React ni DOM ; l'UI le consomme. Les composants de rendu du CV deviennent des composants à props alimentés par un `ResolvedCv`.

**Tech Stack :** Vite, React 18, TypeScript (strict), styled-components 5, i18next (libellés d'UI uniquement), Dexie (+ fake-indexeddb en test), zod, react-router-dom 6, @dnd-kit, date-fns, Vitest + Testing Library, tsx (scripts).

**Spec :** `docs/superpowers/specs/2026-11-30-fabrique-cv-design.md`

## Global Constraints

- App 100 % statique, mono-utilisateur, aucun backend.
- Le rendu imprimé du gabarit `two-columns` reste identique à l'actuel (mise en page, couleurs de sidebar via `-webkit-print-color-adjust: exact`, A4 `210mm × 297mm`, thèmes `default` et `axiome` avec logo).
- Imports absolus depuis `src/` (alias), composants fonction en export par défaut, paires `Name.tsx` + `Name.styled.ts`.
- `src/core/**` n'importe ni React, ni styled-components, ni Dexie, ni `window`/`document`.
- Score ATS déterministe : même CV + même offre (critères figés) ⇒ même score.
- Les occurrences multiples d'un critère ne s'additionnent pas.
- Clé API Claude stockée localement (table `settings`), appel direct navigateur → API.
- Langues : `'fr' | 'en'`.
- Chaque commit se termine par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

**Écart assumé par rapport à la spec :** les dates, le type de contrat et le lieu des expériences/formations sont aujourd'hui des chaînes traduites (« 07/2024 - Aujourd'hui », « CDI », « Bidart » vs « Bidart, France »). Ils vont donc dans le contenu localisé des variantes, pas dans `facts`. `facts` ne garde que ce qui est invariant (entreprise, école, nom, contact).

**Autre écart :** la vérification « titres de section non standards » de la spec est sans objet : les titres viennent des libellés i18n fixes, toujours standards.

## Review Focus

1. **Variante incomplète** (texte FR rempli, EN vide) → le rendu utilise l'autre langue plutôt qu'un trou, et `resolveCv` le signale dans `warnings`. Test : Task 3.
2. **Import d'un fichier invalide** (JSON cassé, `schemaVersion` inconnue, champ manquant) → rejet avec message lisible, base inchangée. Tests : Task 5 et Task 6.
3. **Suppression d'une entrée ou d'une variante utilisée par un CV** → l'item disparaît du CV (entrée) ou bascule sur la première variante (variante), sans plantage. Tests : Task 3 (références orphelines) et Task 6 (nettoyage).
4. **Critères avec caractères spéciaux ou accents** (`C++`, `C#`, `.NET`, `Node.js`, « Développeur » vs « developpeur ») → correspondance correcte, sans faux positif (`Java` ne matche pas `JavaScript`). Test : Task 12.
5. **Échec de l'appel Claude** (clé invalide 401, réseau, réponse non conforme) → erreur affichée, l'offre reste sans critères, rien de partiel n'est enregistré. Test : Task 14.

---

## Structure des fichiers

```
index.html                      # racine Vite (déplacé depuis public/)
vite.config.ts  tsconfig.json  vitest.setup.ts
scripts/build-seed.ts           # en.json + fr.json -> src/data/seed.json
src/
  main.tsx  App.tsx  routes.tsx
  core/
    model.ts                    # types du domaine
    ids.ts                      # newId()
    interpolate.ts              # {{years}} etc.
    resolve.ts                  # resolveCv -> ResolvedCv
    exchange.ts                 # schéma zod + serialize/parse
    seed/fromTranslations.ts    # conversion pure utilisée par le script
    ats/text.ts                 # normalize, cvToSections, matchCriterion
    ats/score.ts                # scoreCv
    ats/extract.ts              # appel Claude + validation
  data/seed.json
  db/db.ts  db/repository.ts  db/hooks.ts
  i18n/index.ts  i18n/ui/{en,fr}.json
  styling/theme.ts  styling/global-styles.ts  styled.d.ts
  templates/
    TwoColumns.tsx  OneColumn.tsx  OneColumn.styled.ts  CvDocument.tsx  usePageOverflow.ts
  components/<existants>/       # convertis en .tsx, alimentés par props
  pages/
    CvListPage.tsx  LibraryPage.tsx  ComposePage.tsx  PrintPage.tsx
    OffersPage.tsx  SettingsPage.tsx
    compose/*  library/*  ats/AtsPanel.tsx
```

---

## Étape 1 — Migration Vite + React + TS

### Task 1 : Outillage Vite, Vitest et point d'entrée

**Files:**
- Create: `index.html`, `vite.config.ts`, `tsconfig.json`, `tsconfig.node.json`, `vitest.setup.ts`, `src/main.tsx`, `src/vite-env.d.ts`, `src/App.test.tsx`
- Modify: `package.json`, `.gitignore`
- Delete: `public/index.html`, `src/index.js`, `src/reportWebVitals.js`, `src/setupTests.js`, `jsconfig.json`

**Interfaces:**
- Produces : scripts `npm run dev`, `npm run build` (`tsc -b && vite build`), `npm test` (`vitest run`), `npm run typecheck` (`tsc -b --noEmit`). Alias : `import x from 'components/...'` résout vers `src/components/...` (plugin `vite-tsconfig-paths`). Import SVG en composant : `import GithubIcon from 'assets/github-icon.svg?react'` (`vite-plugin-svgr`).

- [ ] **Step 1 : Capturer la référence visuelle.** Avec l'app CRA actuelle (`npm start`), faire 4 captures pleine page A4 (FR/EN × thème default/axiome) et 4 PDF via l'aperçu d'impression. Les enregistrer dans le scratchpad (pas dans le repo). Elles servent aux points de contrôle des Tasks 2 et 7.
- [ ] **Step 2 : Remplacer l'outillage.** Retirer `react-scripts`, `web-vitals`, `eslintConfig` CRA ; ajouter `vite`, `@vitejs/plugin-react`, `vite-tsconfig-paths`, `vite-plugin-svgr`, `typescript`, `@types/react`, `@types/react-dom`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`. `tsconfig.json` : `strict: true`, `allowJs: true` (temporaire, retiré en Task 2), `jsx: react-jsx`, `baseUrl: "src"`. `index.html` à la racine, mêmes balises de polices Google et Material Icons que `public/index.html`, `<title>CV</title>`, `lang="fr"`.
- [ ] **Step 3 : Écrire le test de fumée** `src/App.test.tsx` : `render(<App />)` puis `expect(screen.getByText('Kevin Depuydt')).toBeInTheDocument()`.
- [ ] **Step 4 :** `npm test` → PASS ; `npm run build` → succès ; `npm run dev` → la page s'affiche à l'identique des captures.
- [ ] **Step 5 : Commit** `build: migrer de CRA vers Vite + Vitest`.

### Task 2 : Conversion TypeScript

**Files:**
- Modify (renommer + typer) : tous les `src/**/*.js` et `*.jsx` → `.ts` / `.tsx` (y compris `styling/theme.ts`, `styling/global-styles.ts`, `helpers/dates.ts`, `constants.ts`, `i18n/index.ts`)
- Create: `src/styled.d.ts`
- Modify: `tsconfig.json` (retirer `allowJs`)

**Interfaces:**
- Produces : `export type AppTheme = typeof defaultTheme & { logoSrc?: string }` dans `styling/theme.ts` ; `styled.d.ts` déclare `DefaultTheme extends AppTheme`. `export const themes: Record<ThemeId, AppTheme>` avec `type ThemeId = 'default' | 'axiome'`.

- [ ] **Step 1 :** Convertir fichier par fichier. Props typées ; `t(..., { returnObjects: true })` typé localement (sera supprimé en Task 7). `i18n/index.ts` : retirer `debug: true`, remplacer `whitelist` par `supportedLngs`.
- [ ] **Step 2 :** `npm run typecheck` → 0 erreur ; `npm test` → PASS.
- [ ] **Step 3 : Point de contrôle visuel.** Comparer écran + aperçu d'impression aux 8 références du Task 1 Step 1 : aucune différence visible.
- [ ] **Step 4 : Commit** `refactor: convertir le projet en TypeScript`.

---

## Étape 2 — Modèle de données et stockage

### Task 3 : Modèle du domaine et résolution d'un CV

**Files:**
- Create: `src/core/model.ts`, `src/core/ids.ts`, `src/core/interpolate.ts`, `src/core/resolve.ts`
- Test: `src/core/resolve.test.ts`, `src/core/interpolate.test.ts`

**Interfaces:**
- Produces (`model.ts`) :
```ts
export type Lang = 'fr' | 'en';
export type Localized<T> = Record<Lang, T>;
export type EntryKind = 'experience' | 'skill' | 'softSkill' | 'education' | 'language' | 'hobby' | 'reference';
export type TextFields = Record<string, string | string[]>;
export interface Variant { id: string; name: string; content: Localized<TextFields> }
export interface Entry { id: string; kind: EntryKind; facts: Record<string, string>; variants: Variant[]; tags?: string[] }
export interface Contact { email: string; phone: string; linkedin: string; github: string }
export interface Profile { name: string; photo?: Blob; contact: Contact; headlines: Variant[] } // content: { title, introduction }
export interface CvItem { entryId: string; variantId: string }
export interface CvSection { kind: EntryKind; items: CvItem[] }
export type TemplateId = 'two-columns' | 'one-column';
export interface Cv { id: string; name: string; lang: Lang; theme: ThemeId; template: TemplateId; showPhoto: boolean;
  headlineVariantId: string; sections: CvSection[]; offerId?: string; updatedAt: string }
export interface AtsCriterion { id: string; label: string; synonyms: string[];
  category: 'hardSkill' | 'softSkill' | 'title' | 'domain' | 'language' | 'education'; importance: 'required' | 'preferred' }
export interface JobOffer { id: string; title: string; company?: string; rawText: string; lang?: Lang;
  criteria?: AtsCriterion[]; extractedAt?: string }
export interface Library { profile: Profile; entries: Entry[] }
```
  `ThemeId` est déplacé de `styling/theme.ts` vers `core/model.ts` (le thème l'importe).
  Champs texte par kind : experience `title, date, type, location, technologies, description, context, details[]` ; education `date, diploma, diplomaDetails, location` ; skill/softSkill/language/hobby `label` ; reference `job`. Facts : experience `company` ; education `school` ; reference `name, contact`.
- Produces (`resolve.ts`) :
```ts
export interface ResolvedItem { entryId: string; variantId: string; facts: Record<string, string>; text: TextFields }
export interface ResolvedSection { kind: EntryKind; items: ResolvedItem[] }
export interface ResolvedCv { lang: Lang; theme: ThemeId; template: TemplateId; showPhoto: boolean;
  name: string; contact: Contact; photo?: Blob; headline: { title: string; introduction: string };
  sections: ResolvedSection[]; warnings: string[] }
export function resolveCv(cv: Cv, library: Library, vars: Record<string, string | number>): ResolvedCv
```
- Produces : `interpolate(text: string, vars): string` (remplace `{{name}}`, laisse intacts les inconnus) ; `newId(): string` (`crypto.randomUUID()`).

- [ ] **Step 1 : Tests `resolve.test.ts`** (fixture : 2 expériences à 2 variantes, 1 skill) :
  - `resolves selected items in cv order with chosen variant in cv.lang` : les `items` sortent dans l'ordre de `cv.sections`, avec le texte de la variante choisie dans la langue du CV.
  - `interpolates vars in all text fields` : `introduction: 'Depuis {{years}} ans'` + `{ years: 8 }` → `'Depuis 8 ans'`, idem dans les `string[]`.
  - `falls back to the other language when a field is empty` : `fr.description = ''`, `en.description = 'X'` → `'X'`, et `warnings` contient `"experience:<entryId>:<variantId>:description manquant en fr"`.
  - `skips items whose entry no longer exists` : pas de plantage, item absent du résultat.
  - `uses first variant when variantId is unknown`.
- [ ] **Step 2 :** `npx vitest run src/core` → FAIL (modules absents).
- [ ] **Step 3 :** Implémenter `model.ts`, `ids.ts`, `interpolate.ts`, `resolve.ts` selon les signatures.
- [ ] **Step 4 :** `npx vitest run src/core` → PASS.
- [ ] **Step 5 : Commit** `feat(core): modèle du domaine et résolution d'un CV`.

### Task 4 : Seed généré depuis les traductions actuelles

**Files:**
- Create: `src/core/seed/fromTranslations.ts`, `scripts/build-seed.ts`, `src/data/seed.json` (généré, versionné)
- Test: `src/core/seed/fromTranslations.test.ts`
- Modify: `package.json` (script `"seed": "tsx scripts/build-seed.ts"`, devDependency `tsx`)

**Interfaces:**
- Consumes : types de Task 3.
- Produces : `fromTranslations(fr: LegacyTranslations, en: LegacyTranslations): { library: Omit<Library,'profile'> & { profile: Omit<Profile,'photo'> }; cv: Cv }` ; `type LegacyTranslations` décrit la forme actuelle de `en.json`. Le seed (`seed.json`) a la forme `ExchangeFile` de Task 5 sans photo ; la photo vient de `assets/photo-cv.jpg` au chargement (Task 6).

Règles de conversion : appariement FR/EN **par index** dans chaque liste ; chaque entrée a une variante `name: 'par défaut'` ; `profile.job` + `professional.profile.introduction` → `headlines[0]` (`title`, `introduction`) ; contact repris de `en.json` ; le CV initial s'appelle `"CV principal"`, `lang: 'fr'`, `theme: 'default'`, `template: 'two-columns'`, `showPhoto: true`, ordre des sections = ordre actuel de `Wrapper` (skill, softSkill, language, hobby, experience, education) ; les expériences `show: false` et toutes les références sont dans la bibliothèque mais pas dans le CV. Les IDs sont déterministes (`exp-0`, `skill-3`, variante `<entryId>-default`) pour que le seed soit stable d'une génération à l'autre.

- [ ] **Step 1 : Tests** sur les vrais `en.json`/`fr.json` :
  - `creates 9 experiences, 7 visible in the cv` (adapter le chiffre visible au nombre réel de `show: true`, en le comptant dans le test à partir du JSON).
  - `pairs fr and en by index` : `exp-0` a `fr.type === 'CDI'` et `en.type === 'Permanent contract'`.
  - `puts references in library only`.
  - `is deterministic` : deux appels → `toEqual`.
- [ ] **Step 2 :** lancer → FAIL. **Step 3 :** implémenter. **Step 4 :** lancer → PASS.
- [ ] **Step 5 :** `npm run seed` → `src/data/seed.json` créé ; le relire rapidement.
- [ ] **Step 6 : Commit** `feat(core): générer le seed depuis les traductions existantes`.

### Task 5 : Format d'échange (import/export)

**Files:**
- Create: `src/core/exchange.ts`
- Test: `src/core/exchange.test.ts`
- Modify: `package.json` (`zod`)

**Interfaces:**
- Produces :
```ts
export const SCHEMA_VERSION = 1;
export interface ExchangeFile { schemaVersion: 1; exportedAt: string; profile: Omit<Profile,'photo'> & { photo?: string /* data URL */ };
  entries: Entry[]; cvs: Cv[]; offers: JobOffer[] }
export async function serialize(data: { library: Library; cvs: Cv[]; offers: JobOffer[] }): Promise<string>
export async function parse(json: string): Promise<{ library: Library; cvs: Cv[]; offers: JobOffer[] }> // throws ExchangeError
export class ExchangeError extends Error {}
```

- [ ] **Step 1 : Tests :**
  - `round-trips` : `parse(await serialize(x))` égal à `x`, photo comprise (Blob → data URL → Blob, même taille et type).
  - `rejects invalid json` → `ExchangeError` avec message contenant `"JSON invalide"`.
  - `rejects unknown schemaVersion` (`2`) → message contenant `"version"`.
  - `rejects a cv referencing an unknown lang` → message contenant le chemin zod (`cvs.0.lang`).
  - `accepts src/data/seed.json`.
- [ ] **Step 2-4 :** FAIL → implémenter (schéma zod qui reflète `model.ts`) → PASS.
- [ ] **Step 5 : Commit** `feat(core): format d'import/export validé`.

### Task 6 : Base IndexedDB et dépôt

**Files:**
- Create: `src/db/db.ts`, `src/db/repository.ts`, `src/db/hooks.ts`
- Test: `src/db/repository.test.ts`
- Modify: `package.json` (`dexie`, `dexie-react-hooks`, dev `fake-indexeddb`), `vitest.setup.ts` (`import 'fake-indexeddb/auto'`)

**Interfaces:**
- Consumes : `model.ts`, `exchange.ts`, `seed.json`.
- Produces (`repository.ts`, toutes async) :
  `ensureSeeded(photo?: Blob)` (si la base est vide, charge le seed et la photo) ;
  `getLibrary(): Library` ; `saveProfile(p)` ; `saveEntry(e)` ; `deleteEntry(id)` ; `deleteVariant(entryId, variantId)` ;
  `listCvs()` ; `getCv(id)` ; `saveCv(cv)` (met à jour `updatedAt`) ; `duplicateCv(id, name)` ; `deleteCv(id)` ;
  `listOffers()` ; `saveOffer(o)` ; `deleteOffer(id)` (retire `offerId` des CV liés) ;
  `getSetting<T>(key)` / `setSetting(key, value)` ; `exportAll(): string` ; `importAll(json: string)` (remplacement complet, transactionnel).
  `hooks.ts` : `useLibrary()`, `useCv(id)`, `useCvs()`, `useOffers()`, `useOffer(id)` via `useLiveQuery`.
  Base Dexie `cv-factory`, version 1 : `profile: 'id'` (une seule ligne `id: 'me'`), `entries: 'id, kind'`, `cvs: 'id, updatedAt'`, `offers: 'id'`, `settings: 'key'`.

- [ ] **Step 1 : Tests :**
  - `seeds once` : deux `ensureSeeded()` → un seul CV.
  - `deleteEntry removes it from every cv`.
  - `deleteVariant switches cv items to the entry's first remaining variant` ; refuse de supprimer la dernière variante (erreur).
  - `importAll replaces everything` ; `importAll with invalid json leaves db untouched` (contenu identique avant/après).
  - `exportAll then importAll round-trips`.
- [ ] **Step 2-4 :** FAIL → implémenter → PASS.
- [ ] **Step 5 : Commit** `feat(db): stockage IndexedDB et dépôt`.

### Task 7 : Rendu du CV depuis le modèle

**Files:**
- Create: `src/templates/TwoColumns.tsx`, `src/templates/CvDocument.tsx`, `src/i18n/ui/en.json`, `src/i18n/ui/fr.json`
- Modify: tous les composants de section (`Contact`, `Skills`, `SoftSkills`, `Languages`, `Hobbies`, `ProfessionalExperiences`, `Education`, `References`, `ProfessionalProfile`, `ProfileInformations`, `ProfileImage`), `Wrapper` (remplacé par `TwoColumns`), `App.tsx`, `i18n/index.ts`
- Delete: `src/i18n/translations/` (après génération du seed), `LanguageSelector`, `ThemeSelector`
- Test: `src/templates/CvDocument.test.tsx`

**Interfaces:**
- Consumes : `resolveCv`, `ResolvedCv`, `themes`, repository/hooks.
- Produces : `<CvDocument cv={ResolvedCv} />` : choisit le gabarit (`two-columns` seulement pour l'instant), applique `ThemeProvider` avec `themes[cv.theme]`, et fournit les titres de section via `i18n.getFixedT(cv.lang)`. Chaque composant de section reçoit `{ title: string; items: ResolvedItem[] }` (ou les champs du `ResolvedCv` pour profil/contact/photo) au lieu d'appeler `useTranslation`. Clés UI : `sections.experience`, `sections.education`, `sections.skill`, `sections.softSkill`, `sections.language`, `sections.hobby`, `sections.reference`, `sections.contact`, avec les libellés actuels.
  `vars` passés à `resolveCv` : `{ years: getDeveloperActivityYears() }`.

- [ ] **Step 1 : Tests `CvDocument.test.tsx`** (ResolvedCv construit à la main) :
  - `renders sections in given order with fr titles` (`'Expérience professionnelle'`…).
  - `renders experience context + details when description is empty` (comportement actuel conservé).
  - `hides photo when showPhoto is false`.
- [ ] **Step 2-4 :** FAIL → implémenter → PASS.
- [ ] **Step 5 :** `App.tsx` provisoire : `ensureSeeded(photo)` puis affiche le premier CV via `CvDocument` (le routing arrive en Task 8). Mettre à jour `App.test.tsx` (attendre `findByText('Kevin Depuydt')`).
- [ ] **Step 6 : Point de contrôle visuel** : le CV seedé en FR/default, puis (en changeant `lang`/`theme` du CV dans la base via la console) EN/axiome : identiques aux références du Task 1.
- [ ] **Step 7 :** mettre à jour `CLAUDE.md` (sections Commands, Architecture : le contenu vit dans IndexedDB, seed, `src/core`) et `README.md` (commandes Vite).
- [ ] **Step 8 : Commit** `feat: rendre le CV depuis le modèle de données`.

---

## Étape 3 — Éditeur et gabarits

### Task 8 : Navigation, liste des CV, impression, réglages

**Files:**
- Create: `src/routes.tsx`, `src/pages/CvListPage.tsx`, `src/pages/PrintPage.tsx`, `src/pages/SettingsPage.tsx`, `src/components/app-shell/AppShell.tsx` (+ `.styled.ts`)
- Modify: `App.tsx`, `styling/global-styles.ts`, `package.json` (`react-router-dom`)
- Test: `src/pages/CvListPage.test.tsx`, `src/pages/SettingsPage.test.tsx`

**Interfaces:**
- Produces : routes `/` (liste), `/library`, `/cv/:id`, `/cv/:id/print`, `/offers`, `/settings` ; `AppShell` (barre de navigation `id="app-shell"`) entoure toutes les routes sauf `/print`. Les pages `/library`, `/cv/:id`, `/offers` sont des placeholders jusqu'aux Tasks 9, 10, 14.
- `global-styles.ts` : le `@media print` masque `#app-shell` et tout élément `[data-screen-only]` ; retirer `#language-selector`, `#theme-selector` et le `padding` d'écran sur `/print`.
- Settings : champ clé API (`setSetting('anthropicApiKey', …)`, type password), champ modèle (`setSetting('anthropicModel', …)`, défaut `'claude-sonnet-5-5'`), bouton Exporter (télécharge `cv-factory-YYYY-MM-DD.json`), bouton Importer (input fichier + confirmation `window.confirm` avant `importAll`, message d'erreur de `ExchangeError` affiché).

- [ ] **Step 1 : Tests :**
  - `CvListPage` : `lists cvs sorted by updatedAt desc` ; `duplicate creates "<nom> (copie)"` ; `delete asks confirmation`.
  - `SettingsPage` : `shows import error message and keeps data` (fichier invalide).
- [ ] **Step 2-4 :** FAIL → implémenter → PASS.
- [ ] **Step 5 :** vérif manuelle : `/cv/<id>/print` + cmd+P → PDF identique à la référence.
- [ ] **Step 6 : Commit** `feat: navigation, liste des CV, impression et réglages`.

### Task 9 : Bibliothèque (profil, entrées, variantes)

**Files:**
- Create: `src/pages/LibraryPage.tsx`, `src/pages/library/ProfileForm.tsx`, `src/pages/library/EntryList.tsx`, `src/pages/library/EntryEditor.tsx`, `src/pages/library/VariantEditor.tsx`, `src/pages/library/fields.ts` (+ `.styled.ts`)
- Test: `src/pages/library/EntryEditor.test.tsx`

**Interfaces:**
- Consumes : `useLibrary`, `saveProfile`, `saveEntry`, `deleteEntry`, `deleteVariant`.
- Produces : `fields.ts` : `export const ENTRY_FIELDS: Record<EntryKind, { facts: string[]; text: { key: string; multiline?: boolean; list?: boolean }[] }>` (source unique des champs par kind, réutilisée par Task 10) ; `<VariantEditor entry variantId onChange />` réutilisé par Task 10.
- Comportement : onglets par kind ; ajout/suppression d'entrée ; par entrée, liste de variantes (ajouter, dupliquer, renommer, supprimer sauf la dernière) ; édition FR et EN côte à côte ; badge « traduction manquante » si un champ est rempli dans une langue et vide dans l'autre ; profil : nom, contact, photo (upload → Blob), variantes d'accroche. Enregistrement à la perte de focus (pas de bouton Enregistrer).

- [ ] **Step 1 : Tests :** `adds a variant by duplicating the current one` ; `shows missing translation badge` ; `cannot delete the last variant` (bouton désactivé).
- [ ] **Step 2-4 :** FAIL → implémenter → PASS.
- [ ] **Step 5 : Commit** `feat: bibliothèque d'entrées et variantes`.

### Task 10 : Page de composition

**Files:**
- Create: `src/pages/ComposePage.tsx`, `src/pages/compose/SectionPanel.tsx`, `src/pages/compose/CvSettingsBar.tsx`, `src/pages/compose/compose.ts` (+ `.styled.ts`)
- Test: `src/pages/compose/compose.test.ts`, `src/pages/ComposePage.test.tsx`
- Modify: `package.json` (`@dnd-kit/core`, `@dnd-kit/sortable`)

**Interfaces:**
- Consumes : `useCv`, `useLibrary`, `saveCv`, `resolveCv`, `CvDocument`, `VariantEditor`, `ENTRY_FIELDS`.
- Produces (`compose.ts`, pur) : `toggleItem(cv, kind, entryId, defaultVariantId): Cv` (ajoute en fin de section / retire) ; `moveItem(cv, kind, from, to): Cv` ; `moveSection(cv, from, to): Cv` ; `setVariant(cv, entryId, variantId): Cv`.
- Mise en page : panneau gauche (barre de réglages : nom, langue, thème, gabarit, photo, accroche, offre liée ; puis une section repliable par kind, avec les entrées de la bibliothèque cochables, triables par glisser-déposer, sélecteur de variante, bouton « modifier le texte » qui ouvre `VariantEditor` sur la variante choisie) ; à droite, aperçu `CvDocument` mis à l'échelle ; un emplacement réservé `AtsPanel` (Task 15). Lien « Imprimer » vers `/cv/:id/print` (nouvel onglet).

- [ ] **Step 1 : Tests `compose.test.ts`** pour les 4 fonctions (ordre, idempotence de `toggleItem` aller-retour, bornes de `moveItem`). **Test `ComposePage`** : `checking an entry adds it to the preview`.
- [ ] **Step 2-4 :** FAIL → implémenter → PASS.
- [ ] **Step 5 : Commit** `feat: composition d'un CV avec aperçu en direct`.

### Task 11 : Gabarit une colonne et détection de dépassement

**Files:**
- Create: `src/templates/OneColumn.tsx`, `src/templates/OneColumn.styled.ts`, `src/templates/usePageOverflow.ts`
- Modify: `src/templates/CvDocument.tsx`, `src/pages/ComposePage.tsx`
- Test: `src/templates/OneColumn.test.tsx`

**Interfaces:**
- Produces : `CvDocument` choisit `OneColumn` si `template === 'one-column'` ; `usePageOverflow(ref): boolean` (vrai si `scrollHeight` du conteneur A4 > hauteur d'une page A4 en px) ; `CvDocument` accepte `onOverflowChange?: (overflows: boolean) => void`. La page de composition affiche un avertissement si dépassement.
- `OneColumn` : en-tête texte (nom, titre, puis coordonnées sur une ligne en texte brut, sans icônes porteuses d'information) ; photo optionnelle (`showPhoto`) petite à droite de l'en-tête ; puis accroche ; puis les sections dans l'ordre du CV, avec les mêmes titres i18n ; pas de tableaux ni de colonnes ; couleur d'accent du thème pour les titres uniquement. Hauteur auto (peut dépasser une page, contrairement à `two-columns`).

- [ ] **Step 1 : Tests :** `renders contact as plain text` (email et téléphone présents dans `textContent`) ; `renders sections in cv order` ; `contains no table element`.
- [ ] **Step 2-4 :** FAIL → implémenter → PASS.
- [ ] **Step 5 :** vérif manuelle : impression d'un CV une colonne → PDF dont le texte copié-collé sort dans l'ordre de lecture.
- [ ] **Step 6 : Commit** `feat: gabarit ATS une colonne et détection de dépassement`.

---

## Étape 4 — Score ATS

### Task 12 : Texte du CV et correspondance des critères

**Files:**
- Create: `src/core/ats/text.ts`
- Test: `src/core/ats/text.test.ts`

**Interfaces:**
- Consumes : `ResolvedCv`, `AtsCriterion`.
- Produces :
```ts
export type Zone = 'headline' | 'experience' | 'skills' | 'other'; // skill/softSkill/language -> skills ; education/hobby/reference -> other
export interface CvTextSection { zone: Zone; kind?: EntryKind; entryId?: string; text: string }
export function normalize(s: string): string          // minuscules, accents retirés (NFD), espaces compactés
export function cvToSections(cv: ResolvedCv): CvTextSection[] // ordre de lecture du gabarit : two-columns = colonne gauche puis droite
export function matchesTerm(haystack: string, term: string): boolean
export function findCriterion(sections: CvTextSection[], c: AtsCriterion): Zone[] // zones où label ou un synonyme apparaît
```
  `matchesTerm` : compare `normalize(term)` à `normalize(haystack)` avec des frontières « pas de lettre/chiffre/`+`/`#` avant ni après » (et non `\b`, qui casse sur `C++`, `C#`, `.NET`).

- [ ] **Step 1 : Tests `matchesTerm`** : `('Expert React & TypeScript', 'react') → true` ; `('JavaScript', 'Java') → false` ; `('C++ et C#', 'C++') → true` ; `('C++ et C#', 'C') → false` ; `('Node.js, Nest', 'node.js') → true` ; `('ASP.NET Core', '.NET') → true` ; `('Développeur front', 'developpeur') → true`. **Tests `cvToSections`** : headline en premier, puis ordre de lecture du gabarit.
- [ ] **Step 2-4 :** FAIL → implémenter → PASS.
- [ ] **Step 5 : Commit** `feat(ats): extraction du texte et correspondance des critères`.

### Task 13 : Calcul du score

**Files:**
- Create: `src/core/ats/score.ts`
- Test: `src/core/ats/score.test.ts`

**Interfaces:**
- Consumes : Task 12, `resolveCv`, `Library`, `Cv`, `JobOffer`.
- Produces :
```ts
export interface CriterionResult { criterion: AtsCriterion; zones: Zone[]; credit: number }
export interface StructureIssue { code: 'twoColumns' | 'missingContact' | 'langMismatch' | 'overflow'; penalty: number }
export interface Suggestion { criterionId: string; entryId: string; variantId: string; alreadySelected: boolean }
export interface AtsReport { score: number; keywordScore: number; results: CriterionResult[];
  issues: StructureIssue[]; suggestions: Suggestion[] }
export function scoreCv(input: { cv: Cv; library: Library; offer: JobOffer; vars: Record<string, string | number>;
  overflowsOnePage?: boolean }): AtsReport
```
- Barème (constantes exportées `WEIGHTS`, `CREDITS`, `PENALTIES`) :
  - poids : `required = 3`, `preferred = 1` ;
  - crédit d'un critère : trouvé en `headline` ou `experience` → `1` ; seulement en `skills` ou `other` → `0.6` ; absent → `0` ;
  - `keywordScore = round(100 × Σ(poids × crédit) / Σ(poids))` ; offre sans critères → `keywordScore = 0` et aucun résultat ;
  - pénalités : `twoColumns = 10`, `missingContact = 10` (email ou téléphone vide), `langMismatch = 15` (si `offer.lang` défini et ≠ `cv.lang`), `overflow = 5` ;
  - `score = clamp(keywordScore − Σ pénalités, 0, 100)`.
  - suggestions : pour chaque critère à crédit `< 1`, chaque variante de la bibliothèque (dans `cv.lang`, tous champs texte) qui le contient et qui n'est pas déjà la variante affichée ; `alreadySelected` = l'entrée est dans le CV avec une autre variante.

- [ ] **Step 1 : Tests :**
  - `all required found in experience → keywordScore 100`.
  - `mixed` : required React (experience), required Azure (skills only), preferred GraphQL (absent) → `round(100 × (3 + 1.8 + 0) / 7) = 69`.
  - `penalties stack` : même CV en `two-columns` avec `offer.lang = 'en'`, `cv.lang = 'fr'` → `score = 69 − 10 − 15 = 44`.
  - `repetition does not add` : critère cité 5 fois = crédit 1.
  - `deterministic` : deux appels → `toEqual`.
  - `suggests unselected variant containing missing criterion` : `alreadySelected: true` quand l'entrée est affichée avec une autre variante.
- [ ] **Step 2-4 :** FAIL → implémenter → PASS.
- [ ] **Step 5 : Commit** `feat(ats): calcul du score déterministe`.

### Task 14 : Offres et extraction des critères par Claude

**Files:**
- Create: `src/core/ats/extract.ts`, `src/pages/OffersPage.tsx`, `src/pages/offers/OfferEditor.tsx`, `src/pages/offers/CriteriaEditor.tsx`
- Test: `src/core/ats/extract.test.ts`, `src/pages/offers/OfferEditor.test.tsx`

**Interfaces:**
- Consumes : `JobOffer`, `AtsCriterion`, `saveOffer`, `getSetting('anthropicApiKey' | 'anthropicModel')`.
- Produces :
```ts
export class ExtractionError extends Error { kind: 'auth' | 'network' | 'invalidResponse' | 'noApiKey' }
export async function extractCriteria(rawText: string, opts: { apiKey: string; model: string; fetchImpl?: typeof fetch }):
  Promise<{ lang: Lang; criteria: AtsCriterion[] }>
```
  Appel `POST https://api.anthropic.com/v1/messages` en `fetch` direct (pas de SDK), en-têtes `x-api-key`, `anthropic-version`, `anthropic-dangerous-direct-browser-access: true`. Sortie structurée par un outil forcé (`tool_choice`) dont le schéma d'entrée = `{ lang, criteria[] }` sans `id` ; les `id` sont générés côté client ; validation zod de la réponse. **Consulter le skill `claude-api` avant d'écrire cet appel** (version d'API, forme de `tool_choice`, modèle par défaut).
  Consigne du prompt : extraire 10 à 30 critères, compétences techniques et fonctionnelles explicites ou fortement implicites, synonymes et variantes d'écriture usuels (FR et EN), `required` seulement si l'offre l'exige.
- UI `/offers` : liste + création (titre, entreprise, texte collé) ; bouton « Extraire les critères » (désactivé sans clé API, lien vers Réglages) ; état de chargement ; erreurs par `kind` (« Clé API refusée », « Réseau indisponible », « Réponse inattendue, réessayer ») ; éditeur de critères (ajout, suppression, label, synonymes séparés par virgules, importance, catégorie) ; « Ré-extraire » avec confirmation (écrase les critères).

- [ ] **Step 1 : Tests `extract.test.ts`** (`fetchImpl` simulé) : `parses tool_use output and assigns ids` ; `401 → ExtractionError auth` ; `fetch rejects → network` ; `tool input missing criteria → invalidResponse`. **Test `OfferEditor`** : `on extraction error, offer criteria stay undefined and error is shown`.
- [ ] **Step 2-4 :** FAIL → implémenter → PASS.
- [ ] **Step 5 :** vérif manuelle avec une vraie clé et une vraie offre : critères pertinents, enregistrés sur l'offre.
- [ ] **Step 6 : Commit** `feat(ats): offres et extraction des critères par Claude`.

### Task 15 : Panneau ATS dans la composition

**Files:**
- Create: `src/pages/ats/AtsPanel.tsx` (+ `.styled.ts`)
- Modify: `src/pages/ComposePage.tsx`, `CLAUDE.md`, `README.md`
- Test: `src/pages/ats/AtsPanel.test.tsx`

**Interfaces:**
- Consumes : `scoreCv`, `AtsReport`, `useOffer`, `usePageOverflow` (via `onOverflowChange`), `setVariant`/`toggleItem` de Task 10.
- Comportement : affiché si le CV a une offre liée ; score global + score mots-clés ; critères trouvés (avec zones) et manquants, `required` en premier ; problèmes de structure avec leur pénalité ; suggestions cliquables qui appliquent la variante (`setVariant`) ou ajoutent l'entrée (`toggleItem`) ; recalcul à chaque modification du CV (mémoïsé sur `cv`, `library`, `offer`, `overflow`). Si l'offre n'a pas de critères : message + lien vers l'offre.

- [ ] **Step 1 : Tests :** `shows score and missing required criteria first` ; `clicking a suggestion updates the cv variant` ; `no criteria → link to offer`.
- [ ] **Step 2-4 :** FAIL → implémenter → PASS.
- [ ] **Step 5 :** mettre à jour `CLAUDE.md` (pages, `src/core/ats`, barème, clé API) et `README.md`.
- [ ] **Step 6 :** `npm run typecheck && npm test && npm run build` → tout vert.
- [ ] **Step 7 : Commit** `feat(ats): panneau de score dans la composition`.
