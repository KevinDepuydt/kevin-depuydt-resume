# Refonte UI (Tailwind + shadcn/ui, React 19) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refaire l'interface de la fabrique à CV avec Tailwind v4, shadcn/ui et lucide-react, réorganisée autour de la composition d'un CV, après une montée en React 19, sans changer un pixel du CV.

**Architecture:** Les pages (`src/pages/**`, `src/components/app-shell/`) passent de styled-components à Tailwind + composants shadcn copiés dans `src/components/ui/`. Le CV (`src/templates/**`, `src/components/<section>/**`, `src/components/common/**`, `src/styling/**`) reste en styled-components et est isolé du preflight Tailwind et de la taille de police racine. Aucune logique métier (`src/core`, `src/db`) ne change.

**Tech Stack:** React 19, styled-components 6 (CV uniquement), Tailwind CSS v4 (`@tailwindcss/vite`), shadcn/ui (new-york, base neutral, Radix), lucide-react, sonner, @fontsource-variable/inter, Vitest + Testing Library 16.

**Spec:** `docs/superpowers/specs/2026-12-02-refonte-ui-shadcn-design.md`

## Global Constraints

- Le rendu du CV ne change pas : captures de référence de `/cv/:id/print` (gabarits `two-columns` et `one-column` × thèmes `default` et `axiome`, à l'écran et en émulation `print`) identiques avant/après. Le contrôleur prend les références avant la Tâche 1 et compare après les Tâches 1, 2 et 11.
- Le CV reste en styled-components ; aucun fichier sous `src/templates/`, `src/components/<section>/`, `src/components/common/`, `src/styling/` n'utilise de classes Tailwind.
- `@media print` masque `#app-shell` et `[data-screen-only]` ; tout élément d'interface autour de l'aperçu est dans `#app-shell` ou porte `data-screen-only`.
- Imports absolus depuis `src/` (`baseUrl: "src"`) ; l'alias `@/*` → `src/*` existe en plus, pour le CLI shadcn et le code de `components/ui`.
- Composants fonctions, export par défaut (sauf `components/ui`, qui garde les exports nommés shadcn) ; identifiants et commentaires en anglais ; textes d'interface en français.
- Les écritures passent toujours par les mutateurs (`updateCv(id, fn)`, `updateEntry`, `updateProfile`, `modifyOffer`) ; les champs enregistrent au blur via `DraftField` ; ne jamais reconstruire un objet à partir des props pour l'écrire.
- Noms accessibles existants conservés tant que la fonction existe (les tests s'appuient dessus) ; chaque bouton à icône seule a un `aria-label` et une infobulle (`Tooltip`).
- Listes déroulantes de formulaire : `<select>` natif via `NativeSelect` (pas le `Select` Radix).
- Plus aucun `window.confirm` dans `src/` à la fin : confirmation via `useConfirm` (Tâche 3).
- Interface utilisable dès 1280 px de large, sans défilement horizontal ; pas de mode sombre ni de mobile.
- `npm run typecheck`, `npm test`, `npm run build` verts à la fin de chaque tâche.

## Review Focus

- **Preflight Tailwind sur le CV** : les puces `ul`, marges de `h1..h6`/`p`, `img` en bloc, bordures du CV doivent rester ceux d'avant → la comparaison de captures (Tâche 2) l'attrape ; le test `CvDocument` vérifie l'attribut d'isolation.
- **`rem` du CV** : le CV utilise des `rem` calculés sur `html { font-size: 12px }` ; Tailwind veut 16 px. Toute valeur `rem` du CV doit être convertie en `px` exacts (1rem = 12px) → Tâche 2.
- **Écriture concurrente pendant l'édition** : déplacer un champ dans un `Sheet`/`Collapsible` ne doit pas casser l'enregistrement au blur (le composant ne doit pas être démonté avant le blur) → test Tâche 5.
- **Confirmation annulée** : annuler un dialogue ne doit rien supprimer/écraser → tests Tâches 3, 4, 8, 9, 10.
- **Aperçu redimensionné** : l'échelle suit la largeur de colonne sans défilement horizontal et `usePageOverflow` reste en pixels non mis à l'échelle → test `usePreviewScale` Tâche 5.

---

### Task 1: Montée en React 19

**Files:**
- Modify: `package.json`, `package-lock.json`
- Modify: tout fichier que styled-components 6 / React 19 / Testing Library 16 obligent à toucher (types `DefaultTheme` dans `src/styled.d.ts`, props non transitoires, `ReactDOM.render` éventuel, `act`).

**Interfaces:**
- Produces: react@19, react-dom@19, @types/react@19, @types/react-dom@19, styled-components@6 (sans `@types/styled-components`, inclus), @testing-library/react@16 + @testing-library/dom, `@mui/icons-material` retiré.

- [ ] **Step 1:** `npm i react@19 react-dom@19 styled-components@6 && npm i -D @types/react@19 @types/react-dom@19 @testing-library/react@16 @testing-library/dom && npm rm @mui/icons-material @types/styled-components`. Vérifier que `@dnd-kit/*`, `dexie-react-hooks`, `react-router-dom@6`, `@testing-library/user-event@13`, `vite-plugin-svgr` acceptent React 19 (`npm ls react` sans erreur de peer ; monter une dépendance si nécessaire, en le signalant).
- [ ] **Step 2:** `npm run typecheck` puis `npm test` ; corriger. styled-components 6 transmet au DOM les props inconnues : toute prop non-DOM d'un composant stylé doit être transitoire (`$prop`) ; aucun avertissement « React does not recognize the … prop » ne doit apparaître dans la sortie des tests.
- [ ] **Step 3:** `npm run build` passe ; `npm run dev` démarre sans erreur de console.
- [ ] **Step 4:** Commit `chore: React 19, styled-components 6, Testing Library 16`.

(Le contrôleur compare les captures du CV après cette tâche.)

---

### Task 2: Socle Tailwind + shadcn et isolation du CV

**Files:**
- Modify: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/styling/global-styles.ts`, `src/templates/CvDocument.tsx`, `src/pages/PrintPage.tsx`, tous les `*.styled.ts` du CV contenant `rem` (`src/components/profile-informations`, `contact`, `references`, `education`, `professional-experiences`, `common/lists`, `src/templates/OneColumn.styled.ts`, `src/styling/theme.ts`), `vitest.setup.ts`
- Create: `src/index.css`, `components.json`, `src/lib/utils.ts`, `src/components/ui/*` (générés), `src/components/ui/native-select.tsx`
- Test: `src/templates/CvDocument.test.tsx`

**Interfaces:**
- Produces: classes Tailwind disponibles partout ; `cn(...inputs: ClassValue[]): string` dans `src/lib/utils.ts` ; composants shadcn `button input textarea label checkbox switch card badge tabs collapsible sheet dropdown-menu alert-dialog tooltip sonner sidebar scroll-area separator progress skeleton` dans `src/components/ui/` ; `NativeSelect` (`React.ComponentProps<'select'>`, même API qu'un `<select>`, style aligné sur `Input`, chevron lucide) dans `src/components/ui/native-select.tsx` ; attribut `data-cv-root` sur l'élément racine rendu par `CvDocument`.

- [ ] **Step 1: Test d'isolation** — dans `CvDocument.test.tsx`, ajouter `it('marks its root for style isolation')` : le premier élément rendu par `CvDocument` (le conteneur du gabarit) a l'attribut `data-cv-root`. Le lancer : FAIL.
- [ ] **Step 2: Tailwind + shadcn** — `npm i tailwindcss @tailwindcss/vite lucide-react sonner @fontsource-variable/inter`, plugin `tailwindcss()` dans `vite.config.ts`, alias `@/*` → `src/*` dans `tsconfig.json` (`paths`) ; `npx shadcn@latest init` (style new-york, base neutral, CSS `src/index.css`, alias `@/components`, `@/components/ui`, `@/lib/utils`, `@/hooks`) puis `npx shadcn@latest add` des composants listés ci-dessus. `src/index.css` importe Inter et pose `--font-sans: 'Inter Variable', …`. `src/main.tsx` importe `index.css`.
- [ ] **Step 3: Isolation du CV**
  - Convertir chaque `rem` des styles du CV en `px` exacts sur la base 12 px (`3rem` → `36px`, `1.1rem` → `13.2px`, `defaultSpacing: '12px'`, `containerSpacing: '24px'`…).
  - Retirer `html, body { font-size: 12px; font-family: Roboto }` et le `h1..h6 { margin: 0; font-weight: 900 }` de `GlobalStyles`. Les reporter sur `[data-cv-root]` (police Roboto 12 px) et `[data-cv-root] h1..h6`, puis vérifier si `#root` doit garder `align-items: center` et `background: white` pour la page d'impression.
  - Neutraliser le preflight dans le CV. Piste : dans `index.css`, `@layer base { [data-cv-root], [data-cv-root] *, [data-cv-root] *::before, [data-cv-root] *::after { all: revert-layer; } }`. `revert-layer` dans la couche `base` ramène aux styles du navigateur, et les styles styled-components (hors couche) restent prioritaires.
  - Le critère reste la comparaison de captures, pas le moyen.
- [ ] **Step 4: Environnement de test** — `vitest.setup.ts` : stubs `window.matchMedia` (renvoie `matches: false` avec `addEventListener`/`removeEventListener`), `ResizeObserver` (no-op si absent), `Element.prototype.hasPointerCapture`/`scrollIntoView` (no-op) pour Radix. `npm test` : tout vert, y compris le nouveau test.
- [ ] **Step 5:** `npm run typecheck && npm test && npm run build`.
- [ ] **Step 6:** Commit `feat(ui): socle Tailwind v4 + shadcn/ui, CV isolé du preflight`.

(Le contrôleur compare les captures du CV après cette tâche ; une différence bloque la suite.)

---

### Task 3: Coque de l'application, confirmation et primitives de page

**Files:**
- Modify: `src/components/app-shell/AppShell.tsx`, `src/App.tsx`, `src/App.test.tsx`
- Delete: `src/components/app-shell/AppShell.styled.ts`
- Create: `src/components/confirm/useConfirm.tsx`, `src/components/confirm/useConfirm.test.tsx`, `src/components/page/PageHeader.tsx`, `src/components/page/IconAction.tsx`

**Interfaces:**
- Produces:
  - `useConfirm(): [confirm: (options: ConfirmOptions) => Promise<boolean>, dialog: ReactNode]` avec `interface ConfirmOptions { title: string; description?: string; confirmLabel?: string /* défaut 'Confirmer' */; destructive?: boolean }`. Le composant appelant rend `dialog`. L'`AlertDialog` a les boutons « Annuler » et `confirmLabel`. Échap ou « Annuler » résout `false`.
  - `PageHeader({ title: string; description?: ReactNode; actions?: ReactNode })` : `h1` + zone d'actions à droite.
  - `IconAction({ label: string; icon: LucideIcon; onClick?; asChild?; variant?: ButtonProps['variant']; disabled? })` : `Button size="icon"` avec `aria-label={label}` et `Tooltip` affichant `label`.
  - `AppShell` : `SidebarProvider` + `Sidebar collapsible="icon"` (liens CV `FileText` `/` (end), Bibliothèque `Library`, Offres `Briefcase`, Réglages `Settings` ; `NavLink` actif → `isActive`), `SidebarInset` contenant `<Outlet />`, `<Toaster />` (sonner), le tout sous un élément `id="app-shell"`. **Attention** : l'aperçu du CV est rendu dans l'`Outlet` ; c'est la règle print qui masque `#app-shell`… → le `#app-shell` ne doit englober **que la barre latérale et le Toaster**, pas l'`Outlet` (comme aujourd'hui où `#app-shell` est la barre du haut).

- [ ] **Step 1: Tests `useConfirm`** — `resolves true on confirm`, `resolves false on cancel`, `resolves false on Escape`, `shows title, description and confirm label`. FAIL.
- [ ] **Step 2:** Implémenter `useConfirm` sur `AlertDialog` ; tests PASS.
- [ ] **Step 3:** Réécrire `AppShell` ; `App.test.tsx` : le lien « Réglages » existe toujours ; compter les CV dans la liste nommée « CV » (`within(getByRole('list', { name: 'CV' }))`) puisque la barre latérale contient aussi des `listitem`. Le `aria-label="CV"` de la liste est posé à la Tâche 4 ; d'ici là, cibler la liste existante de `CvListPage`, en ajoutant le `aria-label` dès maintenant si nécessaire.
- [ ] **Step 4:** `PageHeader`, `IconAction` (pas de test dédié : couverts par les pages).
- [ ] **Step 5:** `npm run typecheck && npm test && npm run build` ; commit `feat(ui): barre latérale, dialogues de confirmation, primitives de page`.

---

### Task 4: Liste des CV

**Files:**
- Modify: `src/pages/CvListPage.tsx`, `src/pages/CvListPage.test.tsx`
- Delete: `src/pages/CvListPage.styled.ts`

**Interfaces:**
- Consumes: `useConfirm`, `PageHeader`, `IconAction`, `Card`, `Badge`, `toast` (sonner).

Décision (écart à la spec, plus rapide d'un clic) : Dupliquer (`Copy`) et Supprimer (`Trash2`) sont des `IconAction` visibles sur la carte, pas un menu `…`. Imprimer (`Printer`) ouvre `/cv/:id/print` dans un nouvel onglet.

- [ ] **Step 1: Tests** — adapter `delete asks confirmation` et `shows an alert when deleting fails` : cliquer « Supprimer », puis dans le dialogue, « Annuler » → rien supprimé ; « Supprimer » (confirmLabel) → supprimé. Conserver les autres tests (noms « Dupliquer », « Supprimer », « Nouveau CV », `listitem` par CV, alerte d'échec `role="alert"`). Ajouter `it('opens the cv when clicking its card title')`. FAIL là où l'interaction change.
- [ ] **Step 2:** Implémenter : `PageHeader` « Mes CV » + bouton « Nouveau CV » (`Plus`) ; `<ul aria-label="CV">` en grille (`grid-cols-[repeat(auto-fill,minmax(280px,1fr))]`), une `Card` par CV : nom (lien vers `/cv/:id`, étendu à toute la carte), date de mise à jour, badges langue (`FR`/`EN`), gabarit (« Deux colonnes »/« Une colonne »), offre liée (titre, via `useOffers`) ; actions en pied de carte. Toasts : « CV dupliqué », « CV supprimé ». État vide : carte avec « Aucun CV » et bouton « Nouveau CV ».
- [ ] **Step 3:** `npm run typecheck && npm test` ; commit `feat(ui): liste des CV en cartes`.

---

### Task 5: Composition — espace de travail en trois colonnes

**Files:**
- Modify: `src/pages/ComposePage.tsx`, `src/pages/ComposePage.test.tsx`, `src/pages/compose/CvSettingsBar.tsx`, `src/pages/library/DraftField.tsx` (style uniquement)
- Delete: `src/pages/ComposePage.styled.ts`
- Create: `src/pages/compose/usePreviewScale.ts`, `src/pages/compose/usePreviewScale.test.tsx`

**Interfaces:**
- Consumes: `IconAction`, `Collapsible` ou `Sheet`, `NativeSelect`, `Switch`/`Checkbox`, `ScrollArea`.
- Produces:
  - `usePreviewScale(ref: RefObject<HTMLElement | null>, pageWidthPx: number): number` renvoie `min(1, largeurDuConteneur / pageWidthPx)` et se recalcule au redimensionnement (ResizeObserver). Avant la première mesure, il renvoie `0.75`.
  - `ComposePage` tient `settingsOpen: boolean` et le passe aux réglages. `CvSettingsBar` garde sa signature, en plus du style : ses champs gardent leurs libellés (« Nom », « Langue », « Thème », « Gabarit », « Accroche », « Offre liée », « Photo »).
  - La colonne ATS reçoit `onLinkOffer: () => void`, qui ouvre les réglages et donne le focus au champ « Offre liée ».

- [ ] **Step 1: Tests**
  - `usePreviewScale` : `returns container width / page width, capped at 1` (ResizeObserver simulé), `updates on resize`.
  - `ComposePage` : `keeps a field edit when the settings panel closes` (taper dans « Nom », fermer le panneau, vérifier en base que le nom est enregistré) ; `shows a link-offer prompt when no offer is linked` (le clic ouvre les réglages, le champ « Offre liée » est visible).
  - Les tests existants restent verts (« Aperçu », « Le CV dépasse une page », « Traductions manquantes »).
  - FAIL.
- [ ] **Step 2:** Implémenter la mise en page. `h-[calc(100svh)]`, grille `grid-cols-[400px_minmax(0,1fr)_320px]` (sous 1280 px, la colonne ATS passe sous l'aperçu), chaque colonne en `overflow-y-auto`.
  - **Gauche** : en-tête (nom du CV, `IconAction` Imprimer `Printer` en lien `target="_blank"`, `IconAction` « Réglages du CV » `SlidersHorizontal`), réglages repliables, encadré « Traductions manquantes (n) » repliable (`AlertTriangle`), puis les `SectionPanel`.
  - **Centre** : cadre aux dimensions `A4 × scale`, avec `PreviewScaler` en `transform: scale(scale)`, `aria-label="Aperçu"` conservé, et le statut « Le CV dépasse une page » (`role="status"`) au-dessus de l'aperçu.
  - **Droite** : `<aside data-ats-panel data-screen-only>` avec l'`AtsPanel` si une offre est liée, sinon une carte « Lier une offre » (`Link2`) qui appelle `onLinkOffer`.
- [ ] **Step 3:** `npm run typecheck && npm test` ; commit `feat(ui): composition en trois colonnes avec aperçu à l'échelle`.

---

### Task 6: Composition — panneaux de sections

**Files:**
- Modify: `src/pages/compose/SectionPanel.tsx`, `src/pages/library/VariantEditor.tsx` (style seulement si rendu dans la ligne)
- Delete: `src/pages/compose/compose.styled.ts` (si plus utilisé ; `compose.ts` reste)
- Test: `src/pages/ComposePage.test.tsx` (existant), nouveau `src/pages/compose/SectionPanel.test.tsx`

**Interfaces:**
- Consumes: `Collapsible`, `Checkbox`, `NativeSelect`, `IconAction`, `Badge`, `Tooltip`.
- Signature de `SectionPanel` et export `entryLabel` inchangés.

- [ ] **Step 1: Tests (`SectionPanel.test.tsx`)**
  - `shows selected / total count in the header` : « 1/2 ».
  - `toggles an entry with its checkbox` : `onChange` reçoit un mutateur qui coche l'entrée.
  - `opens the text editor with the pencil button` : le bouton « Modifier le texte de <libellé> » est `aria-expanded` et l'éditeur apparaît.
  - `section is expanded by default`.
  - Noms conservés : « Monter la section X », « Descendre la section X », « Variante de <libellé> », « Déplacer ».
  - FAIL.
- [ ] **Step 2:** Implémenter.
  - **En-tête** : déclencheur `Collapsible` (`ChevronRight` pivotant), titre, `Badge` « n/total », `IconAction` `ChevronUp`/`ChevronDown`.
  - **Ligne** : poignée `GripVertical` (« Déplacer »), `Checkbox` reliée au libellé, libellé tronqué (`truncate` + `Tooltip` du libellé complet), `NativeSelect` compact de variante si plusieurs variantes, `IconAction` `Pencil` « Modifier le texte de <libellé> » avec `aria-expanded`. Les lignes non sélectionnées sont atténuées (`text-muted-foreground`). L'éditeur se déplie sous la ligne, sur un fond discret.
  - Le glisser-déposer reste limité aux entrées sélectionnées d'une même section.
- [ ] **Step 3:** `npm run typecheck && npm test` ; commit `feat(ui): sections de composition compactes`.

---

### Task 7: Panneau ATS

**Files:**
- Modify: `src/pages/ats/AtsPanel.tsx`, `src/pages/ats/AtsPanel.test.tsx`
- Delete: `src/pages/ats/AtsPanel.styled.ts`

**Interfaces:**
- Props d'`AtsPanel` inchangées. Libellés conservés : `aria-label="Score ATS"` avec le texte `N / 100`, « Mots-clés : N / 100 », listes « Critères » et « Structure », textes « importance · statut » (`statusText`), suggestions « Activer « X » de Y » / « Ajouter Y (« X ») », « Aucun critère extrait pour cette offre. », « Voir l'offre », « Offre introuvable ».

- [ ] **Step 1: Tests** — ajouter `it('colors the score by threshold')` : `data-level` du score vaut `low` (< 50), `medium` (< 75), `high` sinon. FAIL ; les tests existants restent verts.
- [ ] **Step 2:** Implémenter :
  - une carte avec le score en grand et sa couleur selon `data-level` (destructive / ambre / émeraude) ;
  - une `Progress` à la valeur du score et le sous-score ;
  - chaque critère avec une icône d'état (`XCircle` si manquant, `CircleDashed` si partiel, `CheckCircle2` si trouvé ; `aria-hidden`), le libellé en `strong`, un `Badge` d'importance et le statut en texte discret ;
  - les suggestions en `Button variant="outline" size="sm"` avec `Wand2` ;
  - la structure en lignes avec la pénalité en `Badge` « −N ».
- [ ] **Step 3:** `npm run typecheck && npm test` ; commit `feat(ui): panneau ATS`.

---

### Task 8: Bibliothèque

**Files:**
- Modify: `src/pages/LibraryPage.tsx`, `src/pages/library/{EntryList,EntryEditor,VariantBar,VariantEditor,LocalizedFields,ProfileForm,DraftField}.tsx`, `src/pages/library/EntryEditor.test.tsx`
- Delete: `src/pages/library/library.styled.ts` (s'il ne sert plus à `OffersPage` ; sinon à la Tâche 9)
- Create: `src/pages/LibraryPage.test.tsx`

**Interfaces:**
- Consumes: `Tabs`, `Card`, `Input`, `Textarea`, `Label`, `Badge`, `IconAction`, `useConfirm`, `PageHeader`.
- Signatures des composants de `pages/library/` inchangées ; `KIND_TABS` (dans `fields.ts`) reçoit une icône par type : expérience `Briefcase`, compétence `Wrench`, soft skill `HeartHandshake`, formation `GraduationCap`, langue `Languages`, loisir `Bike`, référence `UserRound`. Le profil utilise `User`.

- [ ] **Step 1: Tests**
  - `LibraryPage.test.tsx` : `shows a count per kind tab` ; `filters the entry list by text` (champ « Filtrer ») ; `adds an entry and selects it`.
  - `EntryEditor.test.tsx` : la suppression d'une variante passe par le dialogue ; « Annuler » ne supprime rien, « Supprimer » supprime.
  - Même adaptation pour la suppression d'une accroche dans `ProfileForm`, avec un test ajouté au fichier de test du profil s'il existe, sinon à `LibraryPage.test.tsx`.
  - FAIL.
- [ ] **Step 2:** Implémenter.
  - **Page** : `PageHeader` « Bibliothèque », `Tabs` (Profil + types, icône et `Badge` de compte).
  - **Types d'entrée** : grille `[300px_1fr]` ; à gauche, une `Card` avec le champ « Filtrer » (`Search`), la liste (élément actif mis en évidence) et le bouton « Ajouter » (`Plus`) ; à droite, l'éditeur dans une `Card`.
  - **Variantes** (`VariantBar`) : pastilles de sélection, avec Renommer (`Pencil`), Dupliquer (`Copy`) et Supprimer (`Trash2`) en `IconAction`, en conservant les noms existants.
  - **Champs** (`LocalizedFields`) : FR et EN en deux colonnes (`grid-cols-2` à partir de `xl`).
  - **Profil** : une carte « Informations » et une carte « Accroches ».
- [ ] **Step 3:** `npm run typecheck && npm test` ; commit `feat(ui): bibliothèque en maître-détail`.

---

### Task 9: Offres

**Files:**
- Modify: `src/pages/OffersPage.tsx`, `src/pages/offers/{OfferEditor,CriteriaEditor}.tsx`, `src/pages/offers/OfferEditor.test.tsx`
- Delete: `src/pages/offers/offers.styled.ts`, `src/pages/library/library.styled.ts` (si encore présent)
- Create: `src/pages/OffersPage.test.tsx`

**Interfaces:**
- Consumes: `Dialog` (à ajouter via `npx shadcn@latest add dialog`), `Card`, `Badge`, `Textarea`, `useConfirm`, `toast`, `IconAction`, `PageHeader`.
- Signatures `OfferEditor({ offer, apiKey, model })` et `CriteriaEditor` inchangées ; libellés de champs conservés (« Titre », « Entreprise », « Texte de l'offre », « Créer l'offre », liste « Offres »).

- [ ] **Step 1: Tests**
  - `OffersPage.test.tsx` :
    - `creates an offer from the dialog and selects it` : « Nouvelle offre », remplissage, « Créer l'offre » ;
    - `shows an API key prompt linking to settings when no key is set` : lien « Réglages » vers `/settings`.
  - `OfferEditor.test.tsx` : la ré-extraction passe par le dialogue ; annuler garde les critères ; un succès appelle `toast.success` (moquer `sonner`).
  - FAIL.
- [ ] **Step 2:** Implémenter.
  - **Page** : `PageHeader` « Offres » + « Nouvelle offre » (`Plus`), qui ouvre un `Dialog` contenant le formulaire actuel. Grille `[300px_1fr]` : liste `aria-label="Offres"` (titre, entreprise, `Badge` du nombre de critères) à gauche, éditeur à droite.
  - **Éditeur** : bouton « Extraire les critères » (`Sparkles`, `Loader2` animé pendant l'appel, désactivé sans clé), confirmation avant d'écraser les critères, toasts de succès et d'erreur (le message d'erreur actuel reste affiché en `role="alert"`).
  - **Critères** (`CriteriaEditor`) : table compacte (libellé, synonymes, catégorie et importance en `NativeSelect`, suppression `Trash2`).
- [ ] **Step 3:** `npm run typecheck && npm test` ; commit `feat(ui): offres en maître-détail avec extraction`.

---

### Task 10: Réglages

**Files:**
- Modify: `src/pages/SettingsPage.tsx`, `src/pages/SettingsPage.test.tsx`
- Delete: `src/pages/SettingsPage.styled.ts`

**Interfaces:**
- Consumes: `Card`, `Input`, `IconAction`, `useConfirm`, `toast`, `PageHeader`. Libellés conservés (clé API, modèle, « Exporter », « Importer »).

- [ ] **Step 1: Tests** — l'import passe par le dialogue (remplacer le `vi.spyOn(window, 'confirm')`) ; `it('does not import when the dialog is cancelled')` ; `it('toggles API key visibility')` (`type="password"` → `text` via « Afficher la clé »). FAIL.
- [ ] **Step 2:** Implémenter : carte « Claude API » (clé masquée + `IconAction` `Eye`/`EyeOff` « Afficher la clé »/« Masquer la clé », modèle), carte « Données » (Exporter `Download`, Importer `Upload` + confirmation, rappel de sauvegarde), toasts « Données exportées » / « Données importées ».
- [ ] **Step 3:** `npm run typecheck && npm test` ; commit `feat(ui): réglages en cartes`.

---

### Task 11: Nettoyage et documentation

**Files:**
- Modify: `CLAUDE.md`, `README.md`, `index.html` (retirer les polices inutilisées par l'interface si elles ne servent plus au CV — Roboto, Noto Serif et Material Icons restent si le CV les utilise)
- Delete: tout `*.styled.ts` restant sous `src/pages/` et `src/components/app-shell/`

- [ ] **Step 1:** Vérifier : `grep -rn "window.confirm" src` → vide ; `ls src/pages/**/*.styled.ts src/components/app-shell/*.styled.ts` → aucun ; `grep -rln "className=" src/templates src/components/common src/styling` → vide (sauf `components/ui`, `page`, `confirm`, `app-shell`).
- [ ] **Step 2:** `CLAUDE.md` / `README.md` : stack (React 19, styled-components 6 pour le CV seulement, Tailwind v4, shadcn/ui dans `src/components/ui/` via `npx shadcn@latest add`, lucide-react, sonner), alias `@/`, isolation du CV (`data-cv-root`, `px` au lieu de `rem`, `revert-layer` ou mécanisme retenu), `useConfirm`, `NativeSelect`, `IconAction`, `PageHeader`, mise en page de la composition, `usePreviewScale`.
- [ ] **Step 3:** `npm run typecheck && npm test && npm run build` ; commit `docs: refonte UI (Tailwind, shadcn/ui, React 19)`.

(Le contrôleur fait la passe visuelle finale : chaque écran à 1440×900 et 1280×800, comparaison des captures du CV, émulation d'impression.)
