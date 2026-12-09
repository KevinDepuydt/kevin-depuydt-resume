# Assistant CV — étapes 3 à 6 (actions ciblées, nouvelles entrées, évaluation, génération) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compléter l'assistant CV : boutons « Améliorer pour l'offre », propositions de nouvelles entrées de bibliothèque, évaluation par 5 recruteurs simulés, génération d'un CV complet depuis la page Offres.

**Architecture:** Même découpage que les étapes 1-2 : métier pur dans `src/core/assistant/` (client Anthropic injectable), persistance dans `src/db/`, UI dans `src/pages/`. Les boutons ciblés passent par la discussion existante ; l'évaluation et la génération sont deux modules purs appelés par l'UI ; la génération produit un `CvPatch` revu dans `PatchReviewDialog` existant.

**Tech Stack:** React 19, TypeScript, Dexie 4, `@anthropic-ai/sdk` 1.16 (beta messages, tool use, structured output `output_config.format.json_schema`), zod, Vitest + jsdom + fake-indexeddb, Tailwind v4 + shadcn/ui, lucide-react.

**Spec:** `docs/superpowers/specs/2026-12-09-assistant-cv-design.md` (sections 1 `newEntry`, 7, 8, 9). Étapes 1-2 déjà livrées (`src/core/assistant/`, `src/pages/assistant/`).

## Global Constraints

- `src/core/` reste pur : ni React, ni Dexie, ni DOM, ni `import.meta.env` ; le SDK y est autorisé.
- Aucune écriture sans clic de Kevin (« Appliquer », « Rétablir le texte précédent », « Appliquer » de `PatchReviewDialog`).
- Aucun fait inventé ; les critères sans preuve sont signalés, jamais écrits.
- Nouvelles variantes : `cvId` du CV concerné ; ids `newId()` hors patch, `ats-` + `newId()` dans un patch (règle de `validatePatch`).
- Évaluation : 5 juges indépendants en parallèle, chacun ne reçoit que l'offre, les critères requis, le texte du CV et la grille ; une réponse invalide est relancée une fois ; calcul sur les réponses valides avec `n = k/5` ; « Évaluation instable » si écart-type > 10 ; écart-type de population arrondi à 1 décimale.
- Génération : composition `modern`, `theme: 'default'`, `showPhoto: false`, langue de l'offre (sinon `fr`), sections `experience`, `skill`, `softSkill` (si utile), `education`, `language` ; budget ≤ ~550 mots imprimés ; au plus 3 tours de score.
- Confirmation (`useConfirm`) avant tout lancement multi-appels avec le nombre d'appels et le nom du modèle.
- UI en français ; `IconAction` (aria-label + tooltip) pour les boutons icône ; jamais `window.confirm` ; `data-screen-only` sur tout élément d'écran dans la composition ; identifiants en anglais ; imports absolus ; composants exportés par défaut.

## Review Focus

- **Bouton « Améliorer pour l'offre » cliqué pendant un échange en cours** : la demande n'est pas perdue, elle part à la fin de l'échange (ou le bouton est désactivé tant que l'assistant travaille). → test Task 1.
- **`newEntry` qui duplique une entrée existante** (même type, même libellé normalisé) : refusée, l'erreur revient au modèle. → test Task 2.
- **Un juge répond un JSON invalide deux fois** : l'évaluation aboutit avec `n = 4/5` et le dit. → test Task 3.
- **Génération dont le patch final est invalide** (id existant, entrée inconnue) : erreur claire dans le dialogue, rien n'est écrit. → test Task 5 et Task 6.
- **Annulation du dialogue de génération en cours** : aucun appel supplémentaire, rien n'est écrit. → test Task 6.

---

### Task 1: Actions ciblées « Améliorer pour l'offre »

**Files:**
- Create: `src/pages/assistant/AssistantBridge.tsx`, `src/pages/assistant/AssistantBridge.test.tsx`
- Modify: `src/pages/ComposePage.tsx` (onglets contrôlés, fournisseur du pont), `src/pages/assistant/AssistantPanel.tsx` (consomme la demande), `src/pages/compose/SectionPanel.tsx` (bouton par élément coché), `src/pages/compose/CvSettingsBar.tsx` (bouton accroche), tests associés

**Interfaces:**
- Produces :

```ts
// AssistantBridge.tsx
export interface AssistantBridgeValue { canAsk: boolean; ask(text: string): void }
export const AssistantBridgeContext: React.Context<AssistantBridgeValue>;   // default: { canAsk: false, ask: () => {} }
export function useAssistantBridge(): AssistantBridgeValue;
export function improveMessage(target: string): string; // `Améliore ${target} pour l'offre.`
```

- `ComposePage` : `const [tab, setTab] = useState<'ats' | 'assistant'>('ats')` ; `ask(text)` passe à l'onglet `assistant` et range `text` dans `pendingAsk` ; `canAsk = Boolean(cv.offerId)`. `AssistantPanel` reçoit `pendingAsk: string | null` et `onAskConsumed(): void` ; dès que `pendingAsk` est défini et que l'assistant n'est pas occupé, il appelle `send(pendingAsk)` puis `onAskConsumed()` ; s'il est occupé, il attend la fin de l'échange.
- Boutons : `IconAction` icône `Sparkles`, aria-label/tooltip « Améliorer pour l'offre » (désactivé avec tooltip « Liez une offre pour améliorer » si `!canAsk`) ; sur chaque élément **coché** du panneau des sections, cible `« <entryLabel(entry, variantId, cv.lang)> »` ; dans la barre de réglages à côté de l'accroche, cible `l'accroche`.

- [ ] **Step 1: Tests** : `improveMessage('l\'accroche')` → « Améliore l'accroche pour l'offre. » ; dans `ComposePage` (moteur mocké comme dans `AssistantPanel.test.tsx`), cliquer le bouton d'un élément coché sélectionne l'onglet « Assistant » et envoie « Améliore « <libellé> » pour l'offre. » ; sans offre liée, le bouton est désactivé ; clic pendant un échange en cours : le message part après la fin de l'échange (deux appels successifs au moteur, dans l'ordre).
- [ ] **Step 2:** `npm test -- src/pages/assistant src/pages/ComposePage.test.tsx src/pages/compose` → FAIL.
- [ ] **Step 3:** Implémenter.
- [ ] **Step 4:** Même commande → PASS ; `npm run typecheck`.
- [ ] **Step 5:** Commit `feat(assistant): actions ciblées « Améliorer pour l'offre »`.

### Task 2: Proposition `newEntry`

**Files:**
- Modify: `src/core/assistant/proposal.ts`, `src/core/assistant/preview.ts`, `src/core/assistant/engine.ts` (schéma zod + JSON de `propose`/`score_draft`), `src/core/assistant/context.ts` (consigne système), tests associés

**Interfaces:**
- Produces : nouvelle partie

```ts
| { type: 'newEntry'; kind: EntryKind; facts: Record<string, string>; content: Localized<TextFields>; addToCv: boolean; position?: number }
```

Application : crée l'entrée (`id: newId()`, `kind`, `facts`, une variante `{ id: newId(), name: `${cv.name} · ${today}`, cvId: cv.id, content }`), et si `addToCv` l'ajoute à la section de son `kind` (créée en fin de `cv.sections` si absente) à `position` ou en fin. Validation : `kind` connu ; contenu FR et EN non vides ; champ obligatoire selon le kind (`label` pour skill/softSkill/language/hobby, `title` + `date` pour experience, `diploma` pour education, `job` + `facts.name` pour reference) ; refus si une entrée du même `kind` a déjà une variante dont le libellé principal (`label`, `title` ou `diploma` en FR) normalisé (`normalize` de `core/ats/text`) est identique : « Cette entrée existe déjà (<entryId>) : proposez une variante ou un ajout au CV ». Empreinte : `new/<kind>/<libellé normalisé>` → `'absent'`. Aperçu : cible « Nouvelle entrée · <libellé du kind> · <libellé> », diffs `before` vides. Une partie `newEntry` peut figurer dans un `group` (ex. avec un `dossier` : non, le dossier exige une entrée existante — `validateProposal` refuse un `dossier` sur une entrée créée dans le même groupe avec un message clair).

- [ ] **Step 1: Tests** : application (entrée + variante dédiée + ajout au CV en position) ; `addToCv: false` n'ajoute rien au CV ; refus doublon (« Rigueur » existe déjà en softSkill) ; refus champ obligatoire manquant ; empreinte périmée après création d'une entrée identique ; aperçu (cible, diffs) ; `propose` avec `newEntry` accepté par le moteur, invalide → `is_error`.
- [ ] **Step 2:** `npm test -- src/core/assistant` → FAIL.
- [ ] **Step 3:** Implémenter ; mettre à jour le message système (« pour ajouter une compétence, une soft skill, une langue… absente de la bibliothèque, utilise `newEntry` »).
- [ ] **Step 4:** `npm test` → PASS ; `npm run typecheck`.
- [ ] **Step 5:** Commit `feat(assistant): proposition de nouvelle entrée de bibliothèque`.

### Task 3: Évaluation pure (`src/core/assistant/evaluate.ts`)

**Files:**
- Create: `src/core/assistant/evaluate.ts`, `src/core/assistant/evaluate.test.ts`

**Interfaces:**
- Consumes: `ExtractionError`, `toExtractionError`, `MessagesClient` (`core/ats/extract.ts`), `cvPlainTextOf` (`core/ats/text.ts`), `resolveCv`.
- Produces :

```ts
export type JudgeStatus = 'prouvé' | 'mentionné' | 'absent';
export interface JudgeVerdict { note: number; criteres: { label: string; statut: JudgeStatus; citation: string }[]; signaux_negatifs: string[]; ameliorations: string[] }
export interface Recurring { text: string; count: number }
export interface EvaluationResult {
  n: number; total: number;                       // valid judges / judges run (5)
  mean: number; stdDev: number; min: number; max: number; unstable: boolean;
  criteria: { label: string; proved: number; mentioned: number; absent: number }[];
  signals: Recurring[]; improvements: Recurring[];
  evaluatedAt: string;
}
export const JUDGES = 5;
export const UNSTABLE_STD_DEV = 10;
export function judgePrompt(offerText: string, requiredLabels: string[], cvText: string): string; // grille de cv-ats-evaluate, en français, verbatim
export function aggregateVerdicts(verdicts: JudgeVerdict[], requiredLabels: string[]): Omit<EvaluationResult, 'signals' | 'improvements' | 'evaluatedAt' | 'total'>;
export function runEvaluation(opts: {
  apiKey: string; model: string; client?: MessagesClient;
  offer: JobOffer; cv: Cv; library: Library; now: Date;
  onProgress?(done: number, total: number): void;
}): Promise<EvaluationResult>;
```

- Prompt de juge : copier mot pour mot la grille et le format JSON du bloc « Prompt de chaque sous-agent » de `.claude/skills/cv-ats-evaluate/SKILL.md` ; sortie structurée par `output_config: { format: { type: 'json_schema', schema } }` (même mécanique que `extract.ts`), validée par zod.
- `runEvaluation` : 5 appels en parallèle, chacun relancé une fois si invalide ; si moins de 1 réponse valide → `ExtractionError('invalidResponse')` ; puis **un appel de synthèse** (structured output `{ signals: Recurring[]; improvements: Recurring[] }`) qui regroupe les signaux négatifs et améliorations similaires des juges valides en comptant leur fréquence (au plus 6 de chaque, triés par fréquence) ; `evaluatedAt = now.toISOString()`.
- Agrégation : moyenne et écart-type de population arrondis à 1 décimale, min, max, `unstable = stdDev > UNSTABLE_STD_DEV`, accord par critère requis (correspondance de `label` insensible à la casse et aux accents ; un critère absent d'une réponse compte « absent »).

- [ ] **Step 1: Tests** (faux client) : notes 55/64/58/62/55 → moyenne 58,8, écart-type 3,7, min 55, max 64, `unstable` faux ; accord par critère ; écart-type 12 → `unstable` ; un juge invalide deux fois → `n = 4`, `total = 5`, 6 appels de juge + 1 synthèse ; tous invalides → `ExtractionError('invalidResponse')` ; clé vide → `noApiKey` sans appel ; le prompt d'un juge contient l'offre, les critères requis et le texte du CV, et ne contient ni score ni nom de fichier.
- [ ] **Step 2:** `npm test -- src/core/assistant/evaluate.test.ts` → FAIL.
- [ ] **Step 3:** Implémenter.
- [ ] **Step 4:** Même commande → PASS ; `npm run typecheck`.
- [ ] **Step 5:** Commit `feat(assistant): évaluation par recruteurs simulés`.

### Task 4: Évaluation dans l'interface

**Files:**
- Create: `src/pages/assistant/EvaluationCard.tsx`, `src/pages/assistant/useEvaluation.ts`, `src/pages/assistant/EvaluationCard.test.tsx`
- Modify: `src/core/assistant/conversation.ts` (nouveau message), `src/core/assistant/context.ts` (`historyToMessages`), `src/core/assistant/engine.ts` (outil `suggest_evaluation`), `src/pages/assistant/AssistantPanel.tsx`, `src/pages/assistant/useAssistant.ts`, `src/pages/ats/AtsPanel.tsx`, tests associés

**Interfaces:**
- Consumes: `runEvaluation`, `EvaluationResult` (Task 3).
- Produces :

```ts
// conversation.ts
| { id: string; role: 'evaluation'; result: EvaluationResult; createdAt: string }
| { id: string; role: 'evaluationSuggestion'; createdAt: string }
// useEvaluation.ts
export default function useEvaluation(cv: Cv, state: AssistantState, offer: JobOffer | undefined):
  { running: boolean; progress: { done: number; total: number } | null; start(): Promise<void>; latest: EvaluationResult | undefined };
// TurnInput / TurnResult (engine.ts)
onEvaluationSuggested?(): void;   // TurnInput
```

- `start()` : `useConfirm` « Lancer l'évaluation ? » / « 6 appels au modèle <model> (5 recruteurs + synthèse). » ; puis `runEvaluation` et `appendMessages(cvId, [{ role: 'evaluation', … }])` ; erreurs comme l'assistant (message `role: 'error'`). `latest` = dernière évaluation de la discussion active.
- `EvaluationCard` : « Recruteurs (n = 5) : moyenne 58,8 · écart-type 3,7 · min 55 · max 64 » ; « Évaluation instable : les recruteurs ne s'accordent pas » si `unstable` ; « Évaluation sur 4 réponses valides sur 5 » si `n < total` ; tableau « Critère requis | Prouvé | Mentionné | Absent » (valeurs `x/n`) ; listes « Signaux négatifs récurrents » et « Améliorations récurrentes » (« texte (3/5) ») ; chaque amélioration a un bouton « Traiter » qui envoie « Traite cette amélioration des recruteurs : « <texte> » ».
- `AssistantPanel` : `IconAction` « Évaluer » (icône `ClipboardCheck`), désactivé sans offre ou pendant un échange/une évaluation ; progression « Évaluation : 3/5 recruteurs… ». Message `evaluationSuggestion` → bulle « L'assistant propose une évaluation par les recruteurs. » avec bouton « Lancer l'évaluation » (même `start()`).
- Outil moteur `suggest_evaluation` (sans paramètre) : appelle `onEvaluationSuggested`, répond « Suggestion affichée à Kevin » ; `useAssistant` ajoute alors un message `evaluationSuggestion`.
- `historyToMessages` : une évaluation devient `[Évaluation recruteurs : moyenne <m> ± <s>, n = <n>/<total>] Améliorations : <a1> ; <a2> …` dans un message assistant ; une suggestion est ignorée.
- `AtsPanel` : sous le score, ligne « Recruteurs : 58,8 ± 3,7 (9 déc.) » quand `latest` existe, et bouton « Évaluer » (même `start()` ; le panneau reçoit le handle via props depuis `ComposePage`).

- [ ] **Step 1: Tests** : `EvaluationCard` (chiffres formatés en français avec virgule, tableau, instable, n < total, « Traiter » appelle `onTreat` avec le texte) ; `AssistantPanel` : « Évaluer » demande confirmation, puis affiche la carte (`runEvaluation` mocké) ; suggestion du moteur → bouton « Lancer l'évaluation » ; `AtsPanel` affiche la ligne « Recruteurs : … » ; `historyToMessages` résume une évaluation.
- [ ] **Step 2:** `npm test -- src/pages/assistant src/pages/ats src/core/assistant` → FAIL.
- [ ] **Step 3:** Implémenter.
- [ ] **Step 4:** `npm test` → PASS ; `npm run typecheck`.
- [ ] **Step 5:** Commit `feat(assistant): évaluation par recruteurs dans l'interface`.

### Task 5: Génération pure d'un CV (`src/core/assistant/generate.ts`)

**Files:**
- Create: `src/core/assistant/generate.ts`, `src/core/assistant/generate.test.ts`

**Interfaces:**
- Consumes: `StreamingClient` (engine.ts) ou `MessagesClient` (extract.ts) — *au choix de l'implémenteur, non streamé suffit* ; `validatePatch`, `applyPatch`, `variantHash`, `CvPatch` (`core/patch.ts`) ; `scoreCv` ; `countPrintedWords` ; règles `rules: string`.
- Produces :

```ts
export type GenerationProgress =
  | { step: 'reading' } | { step: 'round'; round: number; score: number; words: number } | { step: 'finalizing' };
export const MAX_SCORE_ROUNDS = 3;
export function runGeneration(opts: {
  apiKey: string; model: string; client?: MessagesClient;
  rules: string; library: Library; cvs: Cv[]; offers: JobOffer[]; offer: JobOffer;
  now: Date; signal?: AbortSignal; onProgress?(p: GenerationProgress): void;
}): Promise<CvPatch>;
```

- Le modèle reçoit (système mis en cache) : rôle, démarche de `cv-ats-build` (matrice critère × preuve, composition, budget ≤ ~550 mots, rédaction des variantes FR + EN, critères sans preuve dans la note), `rules`, bibliothèque, offre. Outils : `score_patch` (entrée : un brouillon `{ headlineVariants, entryVariants, cv: { name, lang, headlineVariantId, sections }, note }` ; le code complète les ids `ats-` + `newId()` manquants, `cvId` des variantes = id du CV, `offerId`, `template: 'modern'`, `theme: 'default'`, `showPhoto: false`, `kind`/`schemaVersion`/`createdAt`/`base` ; renvoie erreurs de `validatePatch`, score, keywordScore, issues, words) et `submit_patch` (même entrée ; refusé avec erreurs si `validatePatch` échoue ; sinon fin). Au plus `MAX_SCORE_ROUNDS` appels à `score_patch` (au-delà : erreur outil « Plus de tour de score : soumets le patch ») et 8 appels d'outils au total.
- `base.exportedAt = now.toISOString()` ; `base.variantHashes` calculé par le code pour chaque variante existante réutilisée par le CV (`<entryId>/<variantId>` ou `headline/<variantId>`).
- `signal` annulé → `ExtractionError('network', 'Annulé')` sans nouvel appel.
- Nom du CV et des variantes : `ATS · <titre nettoyé de l'offre (cleanOfferTitle de core/ats/title)> · <AAAA-MM-JJ>`.

- [ ] **Step 1: Tests** (faux client scripté) : un tour `score_patch` puis `submit_patch` → patch valide (`validatePatch` sans erreur), ids préfixés `ats-`, `cvId` posé sur les variantes, `variantHashes` des variantes réutilisées, `onProgress` reçoit `reading`, `round` (score, words), `finalizing` ; `submit_patch` invalide (entrée inconnue) → `is_error`, le modèle corrige, patch final valide ; 4e `score_patch` refusé ; annulation via `AbortSignal` ; aucun `submit_patch` après 8 appels → `ExtractionError('invalidResponse', …)`.
- [ ] **Step 2:** `npm test -- src/core/assistant/generate.test.ts` → FAIL.
- [ ] **Step 3:** Implémenter.
- [ ] **Step 4:** Même commande → PASS ; `npm run typecheck`.
- [ ] **Step 5:** Commit `feat(assistant): génération d'un CV pour une offre`.

### Task 6: Génération depuis la page Offres

**Files:**
- Create: `src/pages/offers/GenerateCvDialog.tsx`, `src/pages/offers/GenerateCvDialog.test.tsx`
- Modify: `src/pages/offers/OfferEditor.tsx` (bouton), `src/pages/settings/PatchReviewDialog.tsx` (afficher la note du patch si ce n'est pas déjà le cas ; réutilisé tel quel sinon), `src/db/repository.ts` (`importPatchWithNote(patch)` : `importPatch` puis `appendMessages(newCvId, [{ role: 'assistant', text: patch.note }])` dans la même transaction, testé)

**Interfaces:**
- Consumes: `runGeneration`, `GenerationProgress` (Task 5) ; `PatchReviewDialog` ; `getSetting`.

- Bouton « Générer un CV pour l'offre » (icône `WandSparkles`) dans l'éditeur d'offre : désactivé sans clé API (tooltip « Ajoutez une clé API dans les Réglages ») ou sans critères (tooltip « Extrayez d'abord les critères ») ; `useConfirm` « Générer un CV ? » / « Plusieurs appels au modèle <model> (jusqu'à 3 tours de score). ».
- `GenerateCvDialog` : liste de progression (« Lecture de la bibliothèque… », « Tour 1/3 : score 68, 540 mots », « Finalisation… »), bouton « Annuler » (abort) ; à la fin, ouvre `PatchReviewDialog` ; « Appliquer » → `importPatchWithNote` puis `navigate('/cv/<id>')` et toast « CV créé » ; erreur → message dans le dialogue (copies d'erreur de l'assistant), rien n'est écrit.

- [ ] **Step 1: Tests** (`runGeneration` mocké) : progression affichée ; « Annuler » interrompt (signal aborté) et ferme sans écrire ; patch reçu → revue → « Appliquer » écrit le CV et la discussion avec la note, puis navigue ; erreur → message, base inchangée ; boutons désactivés sans clé ou sans critères. `repository.test.ts` : `importPatchWithNote` crée le CV et une discussion active dont le premier message est la note.
- [ ] **Step 2:** `npm test -- src/pages/offers src/db` → FAIL.
- [ ] **Step 3:** Implémenter.
- [ ] **Step 4:** `npm run typecheck && npm test && npm run build` → tout passe.
- [ ] **Step 5:** Commit `feat(offers): générer un CV pour l'offre`.

### Task 7: Documentation

**Files:** `CLAUDE.md` (paragraphe Assistant : actions ciblées et pont, `newEntry`, évaluation et `evaluate.ts`, génération et `generate.ts`, messages `evaluation`/`evaluationSuggestion`), `docs/guide-utilisation.md` (section « L'assistant » : boutons « Améliorer pour l'offre », « Évaluer », nouvelles entrées ; page Offres : « Générer un CV pour l'offre » ; coût des appels), `.claude/skills/*` inchangés sauf mention « disponible aussi dans l'app » en tête de `cv-ats-build` et `cv-ats-evaluate`.

- [ ] **Step 1:** Rédiger (ne décrire que ce qui existe).
- [ ] **Step 2:** Commit `docs: assistant CV, étapes 3 à 6`.
