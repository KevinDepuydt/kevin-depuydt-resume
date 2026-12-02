# Refonte de l'interface (Tailwind + shadcn/ui) — document de conception

Date : 2026-12-02 · Statut : validé

## Intention

La fabrique à CV fonctionne, mais son interface (liste des CV, composition, bibliothèque, offres, réglages) est quasiment sans style : boutons et liens du navigateur, longue liste à faire défiler, gros boutons « Modifier le texte » sur chaque ligne, score ATS relégué sous l'aperçu. Kevin ne l'a pas encore utilisée au quotidien, mais on voit déjà que l'ergonomie freine la tâche centrale : **adapter un CV à une offre** (choisir les entrées, ajuster leurs textes, suivre le score). On refait l'interface avec Tailwind et shadcn/ui, avec des icônes, et on réorganise les écrans autour de cette tâche.

## Objectifs

1. Interface cohérente et soignée : Tailwind CSS v4, composants shadcn/ui (Radix), icônes lucide-react.
2. Réorganiser les écrans pour l'ergonomie (détail ci-dessous), en priorité la page de composition.
3. Monter la stack en React 19 (prérequis des composants shadcn actuels).
4. Remplacer les `window.confirm` par des dialogues de confirmation et donner un retour visible aux actions longues ou globales (export, import, extraction).

## Non-objectifs

- Aucun changement du modèle de données, du stockage, du score ATS ni de l'extraction.
- Aucun changement visuel du **CV** (gabarits deux colonnes et une colonne, thèmes, impression).
- Pas de mode sombre, pas de responsive mobile (outil personnel sur écran d'ordinateur ; la mise en page doit rester utilisable dès 1280 px de large).
- Pas d'internationalisation de l'interface (elle reste en français).

## Anti-objectifs (échec même si « ça marche »)

- Le CV imprimé ou l'aperçu change d'un pixel (polices, marges, puces, couleurs, coupure de page).
- Une donnée saisie se perd (régression des écritures fonctionnelles `updateCv`/`updateEntry`… et de l'enregistrement au blur).
- L'interface devient plus lente ou plus lourde à manipuler qu'avant (clics supplémentaires pour cocher une entrée, changer de variante, appliquer une suggestion).

## Contraintes

- **Isolation du CV.** Les gabarits et composants de section du CV (`src/templates/**`, `src/components/<section>/**`, `src/components/common/**`, `src/styling/**`) restent en styled-components. Deux sources de régression à neutraliser :
  - le reset (preflight) de Tailwind, global, retire des styles par défaut du navigateur sur lesquels le CV peut s'appuyer (marges de titres et paragraphes, puces de listes, `img` en bloc, bordures) ;
  - `html, body { font-size: 12px }` dans `GlobalStyles` : Tailwind dimensionne en `rem`, l'interface serait réduite d'un quart. Cette taille doit être portée par la racine du CV, pas par `html`.
  Le moyen est laissé au constructeur, le critère est fixe : **captures de référence du CV prises avant tout changement** (aperçu dans la composition et page `/cv/:id/print`, deux gabarits, chaque thème) puis comparées après ; la différence doit être nulle, ou se limiter à un anticrénelage non perceptible validé visuellement.
- **Impression.** `@media print` masque toujours `#app-shell` et `[data-screen-only]` ; tout nouvel élément d'interface visible à l'écran autour de l'aperçu porte `data-screen-only` ou vit dans `#app-shell`.
- **React 19.** react / react-dom 19, @types/react(-dom) 19, styled-components 6 (v5 n'est pas maintenu pour React 19), @testing-library/react 16 (+ @testing-library/dom). Les autres dépendances (dnd-kit, dexie-react-hooks, react-router 6, i18next) sont vérifiées sous React 19. `@mui/icons-material` n'est plus utilisé : retiré.
- **Tests.** Les 125 tests restent verts. Les noms accessibles existants (libellés, rôles, `aria-label`) sont conservés tant que l'écran garde la fonction ; un test ne change que si l'interaction change réellement (ex. confirmation : `window.confirm` → dialogue).
- **Conventions du projet** : imports absolus depuis `src/`, composants fonctions avec export par défaut, identifiants et commentaires en anglais, textes d'interface en français. Les composants shadcn vivent dans `src/components/ui/` (code copié, nommage shadcn en kebab-case accepté pour ce dossier), l'utilitaire `cn` dans `src/lib/utils.ts`. Le CLI shadcn exige un alias (`@/…`) : on l'ajoute dans `tsconfig.json` et Vite en plus de `baseUrl: "src"`.
- Le code des pages de l'interface passe de styled-components à Tailwind ; les fichiers `*.styled.ts` des pages et de l'`AppShell` disparaissent.

## Approches considérées

- **A. Simple habillage** (Tailwind + icônes, mêmes écrans) : rapide, mais laisse les vrais irritants (défilement, aperçu hors écran, score en bas).
- **B. Habillage + réorganisation, composants maison** : bon compromis, peu de dépendances.
- **C. Réorganisation avec shadcn/ui** — **retenue par Kevin**. Rendu plus abouti, dialogues, menus, infobulles et onglets accessibles tout faits ; coût : dépendances Radix, code généré, montée en React 19.
- Variante écartée : shadcn en restant en React 18 (ajout manuel de `forwardRef` à chaque composant). Kevin a choisi de **migrer vers React 19**.

## Ce qui est décidé

### Socle visuel

- Tailwind v4 via `@tailwindcss/vite`, initialisation shadcn (style « new-york », couleur de base neutre), `lucide-react` pour toutes les icônes de l'interface.
- Police de l'interface : Inter (paquet local, pas de CDN) ; Roboto reste la police du CV. *(appel du concepteur)*
- Composants shadcn utilisés : `button`, `input`, `textarea`, `label`, `checkbox`, `switch`, `card`, `badge`, `tabs`, `collapsible`, `dropdown-menu`, `alert-dialog`, `tooltip`, `sonner` (toasts), `sidebar`, `scroll-area`, `separator`, `progress`. Ajouter un composant si un écran le justifie.
- **Listes déroulantes de formulaire : `<select>` natif stylé** (une petite primitive `NativeSelect` dans `components/ui`), pas le `Select` Radix : accessible, rapide au clavier, et testable en jsdom. *(appel du concepteur)*
- Chaque bouton à icône seule a un `aria-label` et une infobulle.

### Structure générale (`AppShell`)

Barre latérale gauche shadcn (`sidebar`, repliable en icônes) avec : CV (`FileText`), Bibliothèque (`Library`), Offres (`Briefcase`), Réglages (`Settings`) ; la page active est mise en évidence. Le contenu occupe le reste de l'écran. L'élément racine garde `id="app-shell"` pour l'impression.

### Liste des CV (`/`)

Grille de cartes, une par CV : nom, date de mise à jour, badges (langue, gabarit en libellé lisible « Deux colonnes » / « Une colonne », offre liée s'il y en a une). Un clic sur la carte ouvre la composition. Actions en icônes : Imprimer (`Printer`), et un menu `…` (Dupliquer `Copy`, Supprimer `Trash2` avec dialogue de confirmation). Bouton principal « Nouveau CV » (`Plus`) dans l'en-tête de page. État vide avec appel à l'action.

### Composition (`/cv/:id`) — écran prioritaire

Espace de travail en trois colonnes, hauteur de l'écran, chaque colonne défile indépendamment :

```
┌──────┬────────────────────────┬─────────────────────┬────────────────┐
│ nav  │ CV principal  [⎙] [⚙]  │                     │ Score ATS  78  │
│      │ ⚠ 2 traductions manq.  │    Aperçu A4        │ ▓▓▓▓▓▓▓░░ 78   │
│      │ ▾ Expériences    5/6 ↑↓│    mis à l'échelle  │ Mots-clés 85   │
│      │ ▾ Compétences    9/9 ↑↓│    pour tenir dans  │ ✗ GraphQL  oblig│
│      │   ⠿ ☑ React      ▾v ✎ │    la colonne       │   → Activer «API»│
│      │   ⠿ ☑ Azure      ▾v ✎ │                     │ ◐ Azure  souh.  │
│      │     ☐ Docker        ✎ │ ⚠ Dépasse une page  │ Structure −10   │
└──────┴────────────────────────┴─────────────────────┴────────────────┘
```

- **Colonne gauche (≈ 380–420 px)** : en-tête avec le nom du CV, bouton Imprimer, bouton Réglages du CV ouvrant un panneau repliable ou une feuille (`Collapsible` ou `Sheet`) avec les champs de `CvSettingsBar` (nom, langue, thème, gabarit, accroche, offre liée, photo). Les avertissements de traduction deviennent un encadré repliable compact avec leur nombre. Puis une section repliable par type d'entrée : titre, compteur « sélectionnées / total », boutons monter/descendre la section (`ChevronUp`/`ChevronDown`). Chaque ligne d'entrée : poignée de glisser-déposer (`GripVertical`), case à cocher, libellé (tronqué avec infobulle), sélecteur de variante compact si plusieurs variantes, bouton icône ✎ (`Pencil`) qui déplie l'éditeur de texte sous la ligne. Les entrées non sélectionnées sont visuellement atténuées.
- **Colonne centrale** : aperçu A4 mis à l'échelle automatiquement pour tenir dans la largeur disponible (pas de défilement horizontal), avec l'indicateur « Le CV dépasse une page » visible au-dessus de l'aperçu quand c'est le cas.
- **Colonne droite (≈ 300–340 px)** : panneau ATS en permanence visible quand une offre est liée : score en grand + barre de progression colorée (rouge < 50, orange < 75, vert sinon), sous-score mots-clés, liste des critères avec icône d'état (manquant `XCircle`, partiel `CircleDashed`/`AlertCircle`, trouvé `CheckCircle2`), badge d'importance, zones, et suggestions en boutons d'action. Sans offre liée : un encart invitant à lier une offre (raccourci vers le champ « Offre liée »). Les libellés, l'ordre de tri et les noms accessibles actuels de l'`AtsPanel` sont conservés.
- En dessous de ~1280 px, la colonne ATS passe sous l'aperçu (comportement acceptable, pas d'optimisation au-delà).

### Bibliothèque (`/library`)

Onglets shadcn (Profil + un onglet par type, avec icône et compteur). Pour les types d'entrées : vue maître-détail, liste à gauche (recherche/filtre par texte, bouton Ajouter `Plus`), éditeur à droite dans une carte. Les variantes s'affichent en onglets ou pastilles avec actions Renommer / Dupliquer / Supprimer (dialogue de confirmation). Champs FR / EN côte à côte quand la largeur le permet. Le profil : carte des informations, carte des accroches.

### Offres (`/offers`)

Maître-détail : liste des offres à gauche (titre, entreprise, nombre de critères en badge) avec « Nouvelle offre » (`Plus`) qui ouvre le formulaire de création (dialogue ou carte en tête de liste) ; à droite l'éditeur : texte de l'offre, bouton « Extraire les critères » (`Sparkles`) avec état de chargement, toast de succès / d'erreur, confirmation par dialogue avant ré-extraction, éditeur de critères en table compacte (libellé, synonymes, catégorie, importance, suppression `Trash2`). Si aucune clé API n'est configurée : encart avec lien vers les Réglages.

### Réglages (`/settings`)

Cartes : « Claude API » (clé masquée avec bouton afficher/masquer `Eye`/`EyeOff`, modèle), « Données » (Exporter `Download`, Importer `Upload` avec dialogue de confirmation, rappel de sauvegarde). Toasts de confirmation.

### Retour utilisateur

- Toasts (`sonner`) pour : export, import, extraction, duplication / suppression de CV.
- Les champs continuent d'enregistrer au blur ; pas de toast par champ.
- États de chargement : squelettes ou texte discret à la place de « Chargement… » brut.

### Précisions (relecture)

- **Page d'impression** : `/cv/:id/print` reste hors de l'`AppShell` (route sœur, déjà le cas dans `src/routes.tsx`) ; elle ne monte ni barre latérale, ni `Toaster`. Le `Toaster` est monté une fois dans l'`AppShell` (donc sous `#app-shell`, masqué à l'impression).
- **Mise à l'échelle de l'aperçu** : on garde le principe actuel (`PreviewScaler` en `transform: scale` dans un cadre aux dimensions mises à l'échelle) ; seule l'échelle devient calculée à partir de la largeur de la colonne (ResizeObserver) au lieu de la constante `0.75`. `transform` n'affecte pas `scrollHeight`, donc `usePageOverflow` continue de mesurer en pixels non mis à l'échelle. Les captures de référence « pixel identique » se comparent sur la page `/cv/:id/print` (échelle 1) et en émulation d'impression ; l'aperçu de la composition est vérifié visuellement.
- **Glisser-déposer et ordre** : comportement inchangé — glisser réordonne les entrées sélectionnées **à l'intérieur d'une section** ; l'ordre des sections se change avec les boutons monter/descendre. Pas de glisser entre sections ni de glisser de sections.
- **Sections et éditeurs** : sections **dépliées par défaut** (comme aujourd'hui), éditeur de texte d'une entrée replié par défaut (comme aujourd'hui, ouvert par ✎). Pas de persistance de l'état déplié. Les tests existants n'ont donc pas à déplier quoi que ce soit.
- **Lien vers une offre** : le champ « Offre liée » des réglages du CV reste le seul moyen de lier une offre ; l'état ouvert/fermé du panneau de réglages vit dans `ComposePage` pour que l'encart vide de la colonne ATS puisse l'ouvrir.
- **Police** : `@fontsource-variable/inter`, importée pour l'interface seulement. Un remesure de `usePageOverflow` au chargement des polices est sans conséquence (le résultat ne dépend que de la police du CV).

## Ce qui est laissé au constructeur

- Le mécanisme d'isolation du CV face au preflight (tant que le critère de captures est tenu).
- Le choix `Sheet` vs `Collapsible` pour les réglages du CV, la présentation exacte des variantes, les tailles de colonnes.
- L'ordre de migration des écrans et le découpage en tâches.
- Les détails de palette au-delà de la base neutre shadcn ; une couleur d'accent sobre est bienvenue.

## Critères d'acceptation

1. `npm run typecheck`, `npm test`, `npm run build` passent.
2. Captures du CV identiques avant/après (cf. Contraintes), y compris en émulation d'impression.
3. Chaque écran vérifié visuellement à 1440×900 et 1280×800 : pas de défilement horizontal, colonnes de la composition qui défilent indépendamment.
4. Plus aucun `window.confirm` dans `src/`.
5. Plus aucun `*.styled.ts` sous `src/pages/` ni `src/components/app-shell/`.
6. CLAUDE.md et README mis à jour (stack React 19, Tailwind/shadcn, isolation du CV, `components/ui`).
