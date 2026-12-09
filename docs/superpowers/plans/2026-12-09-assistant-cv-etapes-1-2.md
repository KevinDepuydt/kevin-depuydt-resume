# Assistant CV — étapes 1 et 2 (propositions + discussion) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un onglet « Assistant » dans la page de composition, où Kevin discute avec Claude de son CV pour l'offre liée et applique, une par une, des propositions (accroche, variante d'élément, disposition, ajout au dossier lié à un fait donné dans la discussion) qui créent toujours des variantes dédiées au CV.

**Architecture:** Tout le métier est pur dans `src/core/assistant/` (propositions, validation, application en mémoire, empreintes, aperçu de score, moteur d'appels d'outils avec client injectable). `src/db/` ajoute la table `conversations` et une application transactionnelle. L'UI (`src/pages/assistant/`) affiche la discussion et les cartes ; elle n'écrit que via le repository.

**Tech Stack:** React 19, TypeScript, Dexie 4, `@anthropic-ai/sdk` ^1.16 (beta messages, streaming, tool use, prompt caching), zod, Vitest + jsdom + fake-indexeddb, Tailwind v4 + shadcn/ui, lucide-react.

**Spec:** `docs/superpowers/specs/2026-12-09-assistant-cv-design.md` (sections 1 à 6 ; les sections 7 à 9 et les propositions `newEntry` / `newCv` feront l'objet de plans suivants).

## Global Constraints

- `src/core/` reste pur : ni React, ni Dexie, ni DOM, ni `import.meta.env` ; le SDK y est autorisé (comme `core/ats/extract.ts`).
- Aucune écriture sans clic « Appliquer » (ou « Rétablir ») de Kevin.
- Un changement de texte crée une nouvelle variante dédiée au CV (`Variant.cvId = cv.id`), sauf si la variante sélectionnée a déjà `cvId === cv.id` et n'est utilisée par aucun autre CV : elle est alors mise à jour sur place.
- Nom d'une variante créée : `` `${cv.name} · ${AAAA-MM-JJ}` `` ; ids : `newId()` (`core/ids`).
- Une proposition de texte qui s'appuie sur un fait de la discussion (`usesChatFacts: true`) doit être un `group` contenant au moins une partie `dossier` ; sinon elle est refusée.
- Une proposition est périmée si une empreinte d'un élément qu'elle lit ou modifie a changé ; « Appliquer » est alors désactivé.
- Ajout au dossier : jamais de suppression ; insertion à la fin de la rubrique `## <section>` du gabarit, ou ajout de la rubrique en fin de dossier si elle manque.
- Au plus 8 appels d'outils par message de Kevin.
- Réglages lus : `anthropicApiKey`, `anthropicModel` (défaut `DEFAULT_MODEL` de `core/ats/extract.ts`).
- UI en français ; `IconAction` (aria-label + tooltip) pour les boutons icône ; `useConfirm`, jamais `window.confirm` ; aucune classe Tailwind dans le code du CV ; l'onglet porte `data-screen-only`.
- Imports absolus depuis `src/` ; composants par défaut exportés ; identifiants et commentaires en anglais.

## Review Focus

- **Deux propositions sur le même élément** (Kevin applique la première, puis la seconde) : la seconde devient périmée, son « Appliquer » est désactivé. → test dans Task 2 (`staleKeys`) et Task 6 (carte).
- **Variante dédiée partagée après duplication d'un CV** : appliquer sur la copie ne modifie pas la variante de l'original, une nouvelle variante est créée. → test dans Task 2.
- **Le modèle propose sur une entrée ou une variante inconnue, ou un FR/EN incomplet** : l'erreur revient au modèle comme résultat d'outil en erreur, rien n'est affiché comme proposition. → test dans Task 4.
- **Clé API absente ou invalide, réseau coupé** pendant un échange : message d'erreur dans la discussion, le message de Kevin reste dans l'historique, rien n'est écrit. → test dans Task 4 (erreurs typées) et Task 7 (affichage).
- **Suppression d'un CV avec discussion et variantes dédiées** : discussion supprimée, variantes dédiées non utilisées ailleurs supprimées (sauf si c'est la dernière variante de l'entrée : gardée, `cvId` retiré). → test dans Task 3.

---

### Task 1: `Variant.cvId` et règles de rédaction partagées

**Files:**
- Modify: `src/core/model.ts`, `src/core/exchange.ts`, `src/core/exchange.test.ts`
- Modify: `.claude/skills/cv-ats-build/references/redaction.md`, `.claude/skills/cv-ats-build/SKILL.md`

**Interfaces:**
- Produces: `Variant.cvId?: string` (id du CV pour lequel l'assistant a créé la variante) ; `variantSchema` l'accepte (donc export, import et patch).

- [ ] **Step 1: Test** `exchange.test.ts` › `round-trips a variant cvId` : une variante avec `cvId: 'cv1'` ressort de `parse(serialize(data))` avec `cvId: 'cv1'` ; une variante sans `cvId` ressort sans la clé.
- [ ] **Step 2:** `npm test -- src/core/exchange.test.ts` → FAIL (`cvId` retiré par zod).
- [ ] **Step 3:** Ajouter `cvId?: string` à `Variant` et `cvId: z.string().optional()` à `variantSchema`.
- [ ] **Step 4:** Même commande → PASS.
- [ ] **Step 5:** Réécrire `redaction.md` en termes neutres : la phrase d'ouverture devient « Référence commune des skills `cv-ats-build` et `cv-ats-evaluate` et de l'assistant de l'app » ; les sources de faits sont « le dossier de l'entrée, les variantes existantes et, dans l'app, les faits que Kevin énonce dans la discussion (consignés dans le dossier en même temps) » ; « Une variante `ats-` » devient « Une nouvelle variante » ; « va dans la note du patch » devient « est signalé (note du patch, ou message de l'assistant) » ; la règle de budget garde « ≤ ~550 mots imprimés » sans parler de `words` ni de `npm run ats`. Déplacer dans `SKILL.md` de `cv-ats-build` (étape 5) la phrase « Vérifier avec `words` dans la sortie de `npm run ats -- score` » et le rappel du préfixe `ats-`.
- [ ] **Step 6:** `npm run typecheck && npm test` → tout passe.
- [ ] **Step 7:** Commit `feat(model): variante dédiée à un CV (cvId) et règles de rédaction partagées`.

### Task 2: Propositions pures (`src/core/assistant/proposal.ts`)

**Files:**
- Create: `src/core/assistant/proposal.ts`, `src/core/assistant/dossier.ts`, `src/core/assistant/proposal.test.ts`, `src/core/assistant/dossier.test.ts`

**Interfaces:**
- Consumes: `Variant.cvId` (Task 1), `variantHash` (`core/patch`).
- Produces :

```ts
export type DossierSection = 'Contexte' | 'Rôle et périmètre' | 'Projets' | 'Technologies et méthodes' | 'Réalisations chiffrées' | 'À ne pas dire';
export type LayoutOp =
  | { op: 'remove'; entryId: string }
  | { op: 'add'; entryId: string; variantId: string; position?: number }
  | { op: 'moveItem'; entryId: string; toIndex: number }
  | { op: 'moveSection'; kind: EntryKind; toIndex: number };
export type ProposalPart =
  | { type: 'headline'; content: Localized<{ title: string; introduction: string }> }
  | { type: 'entryVariant'; entryId: string; content: Localized<TextFields>; position?: number }
  | { type: 'dossier'; entryId: string; section: DossierSection; text: string }
  | { type: 'layout'; ops: LayoutOp[] };
export type ProposalBody = ProposalPart | { type: 'group'; parts: ProposalPart[] };
export interface Proposal {
  id: string; cvId: string; createdAt: string;
  rationale: string;            // one sentence
  usesChatFacts: boolean;
  alternativeGroup?: string;    // proposals sharing it are alternatives: applying one marks the others "notChosen"
  body: ProposalBody;
  fingerprints: Record<string, string>;
}
export interface AssistantState { library: Library; cvs: Cv[] }
export function fingerprintsFor(body: ProposalBody, cv: Cv, state: AssistantState): Record<string, string>;
export function staleKeys(proposal: Proposal, state: AssistantState): string[];
export function validateProposal(proposal: Omit<Proposal, 'fingerprints'>, state: AssistantState): string[]; // French error messages, [] when valid
export interface Replaced { key: string; previous: Variant } // key: `headline/<variantId>` or `<entryId>/<variantId>`
export function applyProposal(state: AssistantState, proposal: Proposal, opts: { newId: () => string; today: string }):
  { state: AssistantState; replaced: Replaced[] };
// dossier.ts
export function appendToDossier(dossier: string | undefined, section: DossierSection, text: string): string;
```

Empreintes (clés) : `headline/<variantId>` et `<entryId>/<variantId>` (variante sélectionnée dans le CV) → `variantHash` ; `dossier/<entryId>` → FNV du texte du dossier (réutiliser l'algorithme de `variantHash` sur une chaîne : extraire `hashString(text)` dans `core/patch.ts`) ; `layout/<cvId>` → hash de `JSON.stringify(cv.sections)`, seulement pour une partie `layout`.

- [ ] **Step 1: Tests `dossier.test.ts`** : `appendToDossier(undefined, 'Technologies et méthodes', '- Git.')` → `"## Technologies et méthodes\n- Git.\n"` ; sur `DOSSIER`= `"## Contexte\nA\n\n## Technologies et méthodes\n- React.\n\n## À ne pas dire\nX\n"`, ajouter `'- Git.'` dans `Technologies et méthodes` donne `"…## Technologies et méthodes\n- React.\n- Git.\n\n## À ne pas dire\nX\n"` (rien d'autre ne change) ; une rubrique absente est ajoutée à la fin précédée d'une ligne vide.
- [ ] **Step 2: Tests `proposal.test.ts`** (état de test : une bibliothèque avec `exp-0` à deux variantes, deux CV `cv1`/`cv2` qui sélectionnent `exp-0-default`, une accroche `headline-default`) :
  - `entryVariant` sur `cv1` : crée une variante `{ id: 'n1', name: 'CV 1 · 2026-12-09', cvId: 'cv1' }`, `cv1` la sélectionne, `cv2` et `exp-0-default` inchangés, `replaced = []`.
  - Seconde `entryVariant` sur `cv1` (variante `n1` dédiée, non partagée) : met à jour `n1` sur place, `replaced[0].previous` = l'ancien `n1`.
  - Variante dédiée à `cv1` mais aussi sélectionnée par `cv2` (CV dupliqué) : nouvelle variante créée, `n1` intact.
  - `headline` : mêmes règles sur `profile.headlines` et `cv.headlineVariantId`.
  - `entryVariant` sur une entrée absente du CV : ajoutée à sa section (créée en fin de `cv.sections` si absente) à `position` ou en fin.
  - `layout` `remove` / `add` / `moveItem` / `moveSection` appliqués dans l'ordre.
  - `group` (`entryVariant` + `dossier`) : les deux effets dans le même état.
  - `validateProposal` renvoie une erreur pour : entrée inconnue ; `dossier` sur une entrée hors `experience`/`education` ; clés FR et EN différentes ou toutes vides ; `layout` `add` d'une variante qui n'appartient pas à l'entrée ; `usesChatFacts: true` sans partie `dossier` (message : « Un fait donné dans la discussion doit être consigné dans le dossier (proposition groupée) »).
  - `staleKeys` : après application d'une proposition sur `exp-0`, une autre proposition sur `exp-0` faite avant renvoie `['exp-0/exp-0-default']` ; une proposition sur l'accroche faite avant renvoie `[]`.
- [ ] **Step 3:** `npm test -- src/core/assistant` → FAIL (modules absents).
- [ ] **Step 4:** Implémenter `dossier.ts` puis `proposal.ts` selon les interfaces ; `applyProposal` n'altère pas l'état reçu (structuredClone ou copies) et applique les parties d'un `group` dans l'ordre sur l'état intermédiaire.
- [ ] **Step 5:** Même commande → PASS ; `npm run typecheck`.
- [ ] **Step 6:** Commit `feat(assistant): propositions, validation et application en mémoire`.

### Task 3: Table `conversations` et application transactionnelle

**Files:**
- Modify: `src/db/db.ts`, `src/db/repository.ts`, `src/db/hooks.ts`
- Create: `src/core/assistant/conversation.ts` (types)
- Test: `src/db/repository.test.ts`, `src/db/db.test.ts`

**Interfaces:**
- Consumes: `Proposal`, `applyProposal`, `staleKeys`, `validateProposal` (Task 2).
- Produces :

```ts
// core/assistant/conversation.ts
export type ProposalStatus = 'pending' | 'applied' | 'ignored' | 'notChosen' | 'reverted';
export type ChatMessage =
  | { id: string; role: 'user' | 'assistant'; text: string; createdAt: string }
  | { id: string; role: 'proposal'; proposal: Proposal; status: ProposalStatus; replaced?: Replaced[]; createdAt: string }
  | { id: string; role: 'error'; text: string; createdAt: string };
export interface Conversation { id: string; cvId: string; createdAt: string; archivedAt?: string; messages: ChatMessage[] }
// db/repository.ts
export function getActiveConversation(cvId: string): Promise<Conversation | undefined>;
export function appendMessages(cvId: string, messages: ChatMessage[]): Promise<void>; // creates the active conversation if needed
export function startNewConversation(cvId: string): Promise<void>;                   // archives the active one
export function setProposalStatus(cvId: string, messageId: string, status: 'ignored'): Promise<void>;
export function applyProposalMessage(cvId: string, messageId: string): Promise<void>;
export function revertProposalMessage(cvId: string, messageId: string): Promise<void>;
// db/hooks.ts
export function useConversation(cvId: string): Conversation | null | undefined;
```

- [ ] **Step 1: Tests** (`repository.test.ts`, fake-indexeddb) :
  - `applyProposalMessage` écrit l'entrée, le CV et le statut `applied` (avec `replaced`) dans une transaction ; les autres propositions du même `alternativeGroup` passent à `notChosen`.
  - Proposition périmée (entrée modifiée après coup via `updateEntry`) : `applyProposalMessage` rejette avec `Error('Les données ont changé depuis cette proposition')` et rien n'est écrit.
  - `revertProposalMessage` sur une proposition appliquée qui avait mis à jour sur place : restaure `previous`, statut `reverted` ; rejette si la variante a changé depuis.
  - `startNewConversation` : l'ancienne a `archivedAt`, `getActiveConversation` renvoie la nouvelle (vide).
  - `deleteCv('cv1')` : supprime ses conversations ; supprime les variantes `cvId === 'cv1'` non sélectionnées par un autre CV ; garde (sans `cvId`) une variante sélectionnée ailleurs ou dernière variante de son entrée.
  - `db.test.ts` : la base v2 s'ouvre en v3 avec la table `conversations` vide, les CV intacts.
- [ ] **Step 2:** `npm test -- src/db` → FAIL.
- [ ] **Step 3:** `db.ts` : `version(3).stores({ conversations: 'id, cvId' })`, `conversations!: Table<Conversation, string>`. Repository : fonctions ci-dessus ; `applyProposalMessage` relit l'état complet dans la transaction (`profile`, `entries`, `cvs`, `conversations`), contrôle `staleKeys` puis `validateProposal`, applique avec `{ newId, today: new Date().toISOString().slice(0, 10) }`, écrit profil, entrées modifiées, CV (avec `updatedAt`) et statuts. `revertProposalMessage` construit la proposition inverse (contenu `previous`) et passe par le même chemin. `deleteCv` devient transactionnel avec le nettoyage décrit.
- [ ] **Step 4:** Même commande → PASS.
- [ ] **Step 5:** Commit `feat(db): discussions et application transactionnelle des propositions`.

### Task 4: Moteur d'appels d'outils (`src/core/assistant/engine.ts`)

**Files:**
- Create: `src/core/assistant/engine.ts`, `src/core/assistant/context.ts`, `src/core/assistant/engine.test.ts`
- Modify: `src/core/ats/extract.ts` (exporter `toExtractionError` et `ExtractionError` réutilisés tels quels)

**Interfaces:**
- Consumes: `Proposal`, `validateProposal`, `fingerprintsFor`, `applyProposal` (Task 2) ; `scoreCv` (`core/ats/score`) ; `ChatMessage` (Task 3).
- Produces :

```ts
export interface StreamingClient {
  beta: { messages: { stream(params: Anthropic.Beta.MessageStreamParams): {
    on(event: 'text', cb: (delta: string) => void): unknown;
    finalMessage(): Promise<Anthropic.Beta.BetaMessage>;
  } } };
}
export interface TurnInput {
  apiKey: string; model: string; client?: StreamingClient;
  rules: string;                    // redaction.md, passed in by the UI (core does not import ?raw)
  state: AssistantState; cvId: string; offer: JobOffer | undefined;
  history: ChatMessage[]; userText: string; now: Date;
  onText(delta: string): void;
  onProposal(proposal: Proposal): void;
}
export const MAX_TOOL_CALLS = 8;
export function runAssistantTurn(input: TurnInput): Promise<{ text: string; proposals: Proposal[]; stoppedAtLimit: boolean }>;
// context.ts
export function buildSystem(rules: string, state: AssistantState, offer: JobOffer | undefined): Anthropic.Beta.BetaTextBlockParam[];
export function cvOutline(cv: Cv, library: Library): string;   // sections in order, each item with entryId, variantId, printed fields
export function historyToMessages(history: ChatMessage[]): Anthropic.Beta.BetaMessageParam[];
```

- Système : deux blocs, `cache_control: { type: 'ephemeral' }` sur le second : (1) rôle + anti-objectifs du spec + `rules` ; (2) JSON de la bibliothèque (entrées, variantes, dossiers, accroches) et de l'offre (titre, texte, critères).
- Outils : `get_cv` (renvoie `cvOutline` + rapport `scoreCv` résumé), `score_draft` (entrée = corps de proposition ; renvoie score avant/après, issues, erreurs de validation), `propose` (entrée = `{ rationale, usesChatFacts, alternativeGroup?, body }` ; validée ; si erreurs, `tool_result` avec `is_error: true` et les messages ; sinon `onProposal` et `tool_result` « Proposition affichée à Kevin, en attente de sa validation »). Schémas JSON écrits à la main dans `engine.ts`, alignés sur `ProposalBody`.
- Historique : `historyToMessages` reconstruit l'échange (messages user/assistant ; une proposition devient une ligne `[Proposition <id> (<type>, <cible>) : <statut>]` dans un message assistant) ; les blocs `tool_use` ne sont pas conservés.
- Les mêmes options que l'extraction : `betas: ['server-side-fallback-2026-07-01']`, `fallbacks: 'default'`, `max_tokens: 16000`.

- [ ] **Step 1: Tests** avec un faux `StreamingClient` qui rejoue des réponses scriptées :
  - Réponse texte seule → `text` rassemblé depuis les deltas, `onText` appelé, aucune proposition.
  - `propose` valide puis texte → une proposition émise (avec `fingerprints`, `cvId`, `id`), le second appel reçoit un `tool_result` non en erreur.
  - `propose` sur une entrée inconnue → `tool_result` `is_error: true` contenant « Entrée inconnue », aucune proposition émise.
  - `usesChatFacts: true` sans `dossier` → `is_error: true`.
  - 9 `tool_use` successifs → arrêt après 8, `stoppedAtLimit: true`.
  - Clé vide → `ExtractionError('noApiKey')` sans appel ; erreur SDK d'authentification → `ExtractionError('auth')`.
  - `buildSystem` : second bloc porte `cache_control` ; contient l'id `exp-0` et le titre de l'offre.
- [ ] **Step 2:** `npm test -- src/core/assistant/engine.test.ts` → FAIL.
- [ ] **Step 3:** Implémenter ; la boucle : appel → collecter `text` et `tool_use` → exécuter chaque outil → `tool_result` → recommencer tant que `stop_reason === 'tool_use'` et compteur < `MAX_TOOL_CALLS` ; `refusal` → `ExtractionError('refusal')`.
- [ ] **Step 4:** Même commande → PASS ; `npm run typecheck`.
- [ ] **Step 5:** Commit `feat(assistant): moteur d'appels d'outils`.

### Task 5: Aperçu d'une proposition (`src/core/assistant/preview.ts`)

**Files:**
- Create: `src/core/assistant/preview.ts`, `src/core/assistant/preview.test.ts`

**Interfaces:**
- Consumes: `applyProposal` (Task 2), `scoreCv`, `resolveCv`, `visibleTextFields`.
- Produces :

```ts
export interface FieldDiff { label: string; lang: Lang; before: string; after: string }
export interface ProposalPreview {
  target: string;                 // « Accroche », « Expérience · <titre> — <entreprise> », « Dossier · <entreprise> », « Disposition »
  diffs: FieldDiff[];             // one per changed field, both languages
  score?: { before: number; after: number; addedIssues: string[]; removedIssues: string[] }; // only with an offer
  wordsBefore: number; wordsAfter: number;
}
export function previewProposal(proposal: Proposal, state: AssistantState, offer: JobOffer | undefined, vars: Record<string, string | number>, now: Date): ProposalPreview;
```

Mots = mots du texte imprimé (même calcul que `core/ats/cli.ts`, à extraire en `countPrintedWords(cv, library, vars)` dans `core/ats/text.ts` et réutilisé par le CLI).

- [ ] **Step 1: Tests** : accroche modifiée → deux `FieldDiff` (`introduction` FR et EN), score avant/après égaux à ceux de `scoreCv` sur chaque état ; ajout d'un mot-clé répété 4 fois → `addedIssues` contient `keywordStuffing` ; sans offre → `score` absent ; `group` → diffs de chaque partie (dossier : `before` = rubrique avant, `after` = rubrique après).
- [ ] **Step 2:** `npm test -- src/core/assistant/preview.test.ts` → FAIL.
- [ ] **Step 3:** Implémenter ; extraire `countPrintedWords` et l'utiliser dans `cli.ts`.
- [ ] **Step 4:** `npm test` → PASS (CLI compris).
- [ ] **Step 5:** Commit `feat(assistant): aperçu des propositions (différences et score)`.

### Task 6: Carte de proposition (`src/pages/assistant/ProposalCard.tsx`)

**Files:**
- Create: `src/pages/assistant/ProposalCard.tsx`, `src/pages/assistant/ProposalCard.test.tsx`

**Interfaces:**
- Consumes: `previewProposal` (Task 5), `staleKeys` (Task 2), `applyProposalMessage`, `revertProposalMessage`, `setProposalStatus` (Task 3).
- Produces: `ProposalCard({ message, cvId, state, offer, vars, onRephrase }: { message: Extract<ChatMessage, { role: 'proposal' }>; …; onRephrase(proposal: Proposal): void })`.

Contenu : titre = `target`, justification, différences (langue du CV dépliée, l'autre dans un `Collapsible` « Voir en anglais » / « Voir en français »), ligne « Score ATS : 66 → 75 » avec les pénalités ajoutées/retirées, « Mots : 579 → 590 » ; en `group`, le texte du dossier est éditable (`Textarea`) avant « Appliquer » et la valeur éditée est enregistrée dans la proposition avant application. Boutons : « Appliquer » (désactivé si périmée, avec « Les données ont changé depuis cette proposition »), « Ignorer », « Reformuler » ; statut `applied` avec `replaced` non vide → « Rétablir » ; badges de statut « Appliquée », « Ignorée », « Non retenue », « Rétablie ». Erreur d'application → `toast.error`.

- [ ] **Step 1: Tests** (Testing Library, repository mocké avec `vi.mock('db/repository')`) : affiche cible, justification, `before`/`after` de la langue du CV et « Score ATS : 66 → 75 » ; « Appliquer » appelle `applyProposalMessage(cvId, message.id)` ; proposition périmée → bouton désactivé et message affiché ; « Reformuler » appelle `onRephrase` ; statut `applied` + `replaced` → « Rétablir » appelle `revertProposalMessage` ; édition du dossier puis « Appliquer » → la proposition enregistrée contient le texte édité.
- [ ] **Step 2:** `npm test -- src/pages/assistant/ProposalCard.test.tsx` → FAIL.
- [ ] **Step 3:** Implémenter (Card, Button, Badge, Collapsible, Textarea de `components/ui`). Ajouter au repository `updateProposalDossierText(cvId, messageId, partIndex, text)` si nécessaire pour l'édition, testé dans `repository.test.ts`.
- [ ] **Step 4:** Même commande → PASS.
- [ ] **Step 5:** Commit `feat(assistant): carte de proposition`.

### Task 7: Panneau Assistant et onglets de la page de composition

**Files:**
- Create: `src/pages/assistant/AssistantPanel.tsx`, `src/pages/assistant/useAssistant.ts`, `src/pages/assistant/AssistantPanel.test.tsx`
- Modify: `src/pages/ComposePage.tsx` (l'`aside data-ats-panel` devient un `Tabs` « Score ATS » | « Assistant »), `src/pages/ComposePage.test.tsx`

**Interfaces:**
- Consumes: `runAssistantTurn` (Task 4), `useConversation`, `appendMessages`, `startNewConversation` (Task 3), `ProposalCard` (Task 6), `getSetting`.
- Produces: `AssistantPanel({ cv, library, cvs, offer }: { cv: Cv; library: Library; cvs: Cv[]; offer: JobOffer | null | undefined })` ; `useAssistant(cv, …)` → `{ messages, streamingText, busy, send(text: string): Promise<void>, newConversation(): Promise<void> }`.

- `useAssistant.send` : ajoute le message user (`appendMessages`), appelle `runAssistantTurn` avec `rules` importé par `import rules from '../../../.claude/skills/cv-ats-build/references/redaction.md?raw'`, l'état courant (`library`, tous les CV via `useCvs`), l'offre, l'historique ; `onText` met à jour `streamingText` ; à la fin, ajoute le message assistant et les propositions (`status: 'pending'`) ; erreur → message `role: 'error'` (« Clé API manquante : ajoutez-la dans les Réglages » avec lien `/settings`, « Clé API refusée », « Réseau indisponible », « Le modèle a refusé de répondre ») ; `stoppedAtLimit` → message assistant « J'ai atteint la limite de 8 actions pour ce message ; dis-moi si je continue. ».
- Panneau : liste des messages (bulles user/assistant, `ProposalCard`, erreurs), texte en cours de streaming, `Textarea` + « Envoyer » (Entrée envoie, Maj+Entrée saute une ligne), désactivé pendant `busy` ; `IconAction` « Nouvelle discussion » (`MessageSquarePlus`) avec `useConfirm` ; sans offre liée, une ligne « Aucune offre liée : je peux réécrire et ajouter des faits, mais pas adapter à une offre. ». « Reformuler » d'une carte envoie `Reformule la proposition <id> (<target>).`.
- Onglets : `Tabs` shadcn, onglet par défaut « Score ATS » ; contenu « Score ATS » = contenu actuel de l'`aside` (AtsPanel ou carte « Lier une offre ») ; l'`aside` garde `data-ats-panel` et `data-screen-only`. Disposition existante inchangée (troisième colonne à partir de 1150 px, sinon sous l'aperçu).

- [ ] **Step 1: Tests** (`runAssistantTurn` mocké via `vi.mock('core/assistant/engine')`, fake-indexeddb) : envoyer « Raccourcis l'accroche » affiche le message, puis la réponse et une carte ; sans clé API → message d'erreur avec lien vers les Réglages et le message user conservé ; « Nouvelle discussion » confirmée vide la liste ; `ComposePage` affiche les onglets « Score ATS » et « Assistant », « Score ATS » sélectionné par défaut.
- [ ] **Step 2:** `npm test -- src/pages/assistant src/pages/ComposePage.test.tsx` → FAIL.
- [ ] **Step 3:** Implémenter.
- [ ] **Step 4:** `npm run typecheck && npm test && npm run build` → tout passe.
- [ ] **Step 5:** Vérification manuelle (`npm run dev`, clé API réelle) sur le CV « ATS · Développeur Front-End React Senior » : demander « Raccourcis la puce IA d'Axiome », appliquer, vérifier l'aperçu et le score ; demander « J'ai utilisé Vitest chez Axiome, ajoute-le » → carte groupée puce + dossier ; « Reformuler » ; « Rétablir ».
- [ ] **Step 6:** Badge des variantes dédiées dans la bibliothèque : dans `src/pages/library/VariantBar.tsx`, une variante avec `cvId` affiche un `Badge` « CV : <nom du CV> » (ou « CV supprimé » si l'id est inconnu) ; test dans `src/pages/library/EntryEditor.test.tsx` (`shows the CV a dedicated variant belongs to`).
- [ ] **Step 7:** Commit `feat(assistant): panneau de discussion dans la page de composition`.

### Task 8: Documentation

**Files:**
- Modify: `CLAUDE.md` (nouveau paragraphe **Assistant** : `core/assistant/` et ses fichiers, table `conversations` (Dexie v3), règle des variantes dédiées `cvId`, propositions groupées avec le dossier, onglets de la composition, règles partagées `redaction.md`), `docs/guide-utilisation.md` (section « L'assistant » : discuter, appliquer, reformuler, rétablir, faits ajoutés au dossier, coût des appels)

- [ ] **Step 1:** Rédiger.
- [ ] **Step 2:** Commit `docs: assistant CV`.
