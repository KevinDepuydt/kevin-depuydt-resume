import Anthropic from '@anthropic-ai/sdk';
import type { BetaMessageStreamParams } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { z } from 'zod';
import type { EntryKind, JobOffer } from 'core/model';
import { newId } from 'core/ids';
import {
  applyProposal,
  fingerprintsFor,
  validateProposal,
  type AssistantState,
  type DossierSection,
  type Proposal,
  type ProposalBody,
} from 'core/assistant/proposal';
import type { ChatMessage } from 'core/assistant/conversation';
import { buildSystem, cvOutline, cvVars, historyToMessages } from 'core/assistant/context';
import { scoreCv, type AtsReport } from 'core/ats/score';
import { ExtractionError, toExtractionError } from 'core/ats/extract';

/** The subset of the Anthropic client used here, so tests can inject a fake. */
export interface StreamingClient {
  beta: {
    messages: {
      stream(params: BetaMessageStreamParams): {
        on(event: 'text', cb: (delta: string) => void): unknown;
        finalMessage(): Promise<Anthropic.Beta.BetaMessage>;
      };
    };
  };
}

export interface TurnInput {
  apiKey: string;
  model: string;
  client?: StreamingClient;
  /** redaction.md, passed in by the UI (core does not import `?raw`). */
  rules: string;
  state: AssistantState;
  cvId: string;
  offer: JobOffer | undefined;
  history: ChatMessage[];
  userText: string;
  now: Date;
  onText(delta: string): void;
  onProposal(proposal: Proposal): void;
  /** The model suggested an evaluation by the simulated recruiters (called at most once per turn). */
  onEvaluationSuggested?(): void;
}

export interface TurnResult {
  text: string;
  proposals: Proposal[];
  stoppedAtLimit: boolean;
}

const PARAGRAPH = '\n\n';

/** Tool calls allowed per message from Kevin. */
export const MAX_TOOL_CALLS = 8;

const ENTRY_KINDS = ['experience', 'skill', 'softSkill', 'education', 'language', 'hobby', 'reference'] as const satisfies readonly EntryKind[];
const DOSSIER_SECTIONS = [
  'Contexte',
  'Rôle et périmètre',
  'Projets',
  'Technologies et méthodes',
  'Réalisations chiffrées',
  'À ne pas dire',
] as const satisfies readonly DossierSection[];

// --- zod schemas (mirror ProposalBody) ---

const TextFieldsSchema = z.record(z.string(), z.union([z.string(), z.array(z.string())]));
const localized = <T extends z.ZodType>(schema: T) => z.object({ fr: schema, en: schema });

const LayoutOpSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('remove'), entryId: z.string() }),
  z.object({ op: z.literal('add'), entryId: z.string(), variantId: z.string(), position: z.number().int().optional() }),
  z.object({ op: z.literal('moveItem'), entryId: z.string(), toIndex: z.number().int() }),
  z.object({ op: z.literal('moveSection'), kind: z.enum(ENTRY_KINDS), toIndex: z.number().int() }),
]);

const PartSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('headline'), content: localized(z.object({ title: z.string(), introduction: z.string() })) }),
  z.object({
    type: z.literal('entryVariant'),
    entryId: z.string(),
    content: localized(TextFieldsSchema),
    position: z.number().int().optional(),
  }),
  z.object({ type: z.literal('dossier'), entryId: z.string(), section: z.enum(DOSSIER_SECTIONS), text: z.string() }),
  z.object({ type: z.literal('layout'), ops: z.array(LayoutOpSchema) }),
  z.object({
    type: z.literal('newEntry'),
    kind: z.enum(ENTRY_KINDS),
    facts: z.record(z.string(), z.string()),
    content: localized(TextFieldsSchema),
    addToCv: z.boolean(),
    position: z.number().int().optional(),
    dossier: z.string().optional(),
  }),
]);

const BodySchema = z.union([PartSchema, z.object({ type: z.literal('group'), parts: z.array(PartSchema) })]);

const ProposeInputSchema = z.object({
  rationale: z.string(),
  usesChatFacts: z.boolean(),
  alternativeGroup: z.string().optional(),
  body: BodySchema,
});

const ScoreDraftInputSchema = z.object({ body: BodySchema });

// --- JSON schemas given to the model (hand-written, aligned on ProposalBody) ---

const TEXT_FIELDS_JSON = {
  type: 'object',
  description:
    "Champs de texte de la variante (expérience : title, date, type, location, technologies, description, context, details ; compétence : ceux de la variante existante). Une valeur est une chaîne ou un tableau de chaînes (puces).",
  additionalProperties: { anyOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] },
};

const localizedJson = (schema: object) => ({
  type: 'object',
  properties: { fr: schema, en: schema },
  required: ['fr', 'en'],
  additionalProperties: false,
});

const LAYOUT_OP_JSON = {
  anyOf: [
    {
      type: 'object',
      description: 'Retire un élément du CV.',
      properties: { op: { const: 'remove' }, entryId: { type: 'string' } },
      required: ['op', 'entryId'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description: "Ajoute (ou réactive) un élément avec une variante existante de l'entrée, à la position donnée dans sa section.",
      properties: { op: { const: 'add' }, entryId: { type: 'string' }, variantId: { type: 'string' }, position: { type: 'integer' } },
      required: ['op', 'entryId', 'variantId'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description: 'Déplace un élément dans sa section.',
      properties: { op: { const: 'moveItem' }, entryId: { type: 'string' }, toIndex: { type: 'integer' } },
      required: ['op', 'entryId', 'toIndex'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description: 'Déplace une section.',
      properties: { op: { const: 'moveSection' }, kind: { type: 'string', enum: [...ENTRY_KINDS] }, toIndex: { type: 'integer' } },
      required: ['op', 'kind', 'toIndex'],
      additionalProperties: false,
    },
  ],
};

const PART_JSON = {
  anyOf: [
    {
      type: 'object',
      description: "Nouvelle accroche du CV (titre et introduction), FR + EN.",
      properties: {
        type: { const: 'headline' },
        content: localizedJson({
          type: 'object',
          properties: { title: { type: 'string' }, introduction: { type: 'string' } },
          required: ['title', 'introduction'],
          additionalProperties: false,
        }),
      },
      required: ['type', 'content'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description:
        "Nouveau texte d'une entrée existante de la bibliothèque, FR + EN avec les mêmes champs ; l'élément est ajouté au CV (à position dans sa section) s'il n'y est pas.",
      properties: {
        type: { const: 'entryVariant' },
        entryId: { type: 'string' },
        content: localizedJson(TEXT_FIELDS_JSON),
        position: { type: 'integer' },
      },
      required: ['type', 'entryId', 'content'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description: "Ajout en fin de rubrique du dossier d'une expérience ou d'une formation (en français, jamais de suppression).",
      properties: {
        type: { const: 'dossier' },
        entryId: { type: 'string' },
        section: { type: 'string', enum: [...DOSSIER_SECTIONS] },
        text: { type: 'string' },
      },
      required: ['type', 'entryId', 'section', 'text'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description:
        "Nouvelle entrée de la bibliothèque, absente jusqu'ici (compétence, soft skill, langue…), avec une variante dédiée à ce CV ; ajoutée au CV (à position dans sa section) si addToCv. Champs obligatoires, FR + EN : label (skill, softSkill, language, hobby), title et date (experience), diploma (education), job (reference, avec facts.name). facts : données non traduites (experience : company… ; education : school ; reference : name). Une expérience est un doublon si intitulé, entreprise et dates sont identiques.",
      properties: {
        type: { const: 'newEntry' },
        kind: { type: 'string', enum: [...ENTRY_KINDS] },
        facts: { type: 'object', additionalProperties: { type: 'string' } },
        content: localizedJson(TEXT_FIELDS_JSON),
        addToCv: { type: 'boolean' },
        position: { type: 'integer' },
        dossier: {
          type: 'string',
          description:
            "Dossier Markdown de la nouvelle entrée (expérience ou formation seulement, en français) : y consigner les faits donnés dans la discussion.",
        },
      },
      required: ['type', 'kind', 'facts', 'content', 'addToCv'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description: 'Changement de disposition du CV, sans toucher aux textes.',
      properties: { type: { const: 'layout' }, ops: { type: 'array', items: LAYOUT_OP_JSON } },
      required: ['type', 'ops'],
      additionalProperties: false,
    },
  ],
};

const BODY_JSON = {
  anyOf: [
    ...PART_JSON.anyOf,
    {
      type: 'object',
      description: "Plusieurs parties appliquées ensemble (obligatoire pour un fait donné dans la discussion : texte + dossier).",
      properties: { type: { const: 'group' }, parts: { type: 'array', items: PART_JSON } },
      required: ['type', 'parts'],
      additionalProperties: false,
    },
  ],
};

const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: 'get_cv',
    description:
      "Renvoie le CV de la discussion tel qu'il est imprimé, dans l'ordre de lecture (accroche, puis chaque section avec les ids d'entrée et de variante sélectionnée), et son score ATS pour l'offre liée.",
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'score_draft',
    description:
      "Score ATS d'un brouillon de proposition sans le montrer à Kevin : score avant et après, problèmes de structure, erreurs de validation. Sert à corriger un brouillon avant de le proposer.",
    input_schema: { type: 'object', properties: { body: BODY_JSON }, required: ['body'], additionalProperties: false },
  },
  {
    name: 'propose',
    description:
      "Soumet une proposition à Kevin, affichée en carte ; rien n'est écrit avant qu'il l'applique. Renvoie une erreur si la proposition est invalide.",
    input_schema: {
      type: 'object',
      properties: {
        rationale: { type: 'string', description: "Une phrase : pourquoi ce changement pour cette offre." },
        usesChatFacts: {
          type: 'boolean',
          description: 'true si le texte s\'appuie sur un fait donné par Kevin dans la discussion (body doit alors être un group avec une partie dossier).',
        },
        alternativeGroup: {
          type: 'string',
          description: 'Identifiant commun aux versions alternatives d\'un même changement ; une seule sera appliquée.',
        },
        body: BODY_JSON,
      },
      required: ['rationale', 'usesChatFacts', 'body'],
      additionalProperties: false,
    },
  },
  {
    name: 'suggest_evaluation',
    description:
      "Propose à Kevin une évaluation du CV par 5 recruteurs simulés (bouton à cliquer ; c'est lui qui la lance, elle coûte 6 appels au modèle). À utiliser quand le CV semble prêt pour l'offre, une fois par message au plus.",
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
];

// --- tools ---

interface ToolOutcome {
  content: string;
  isError?: boolean;
  proposal?: Proposal;
}

interface ToolContext {
  input: TurnInput;
  /** Set once an evaluation was suggested in this turn. */
  evaluationSuggested: boolean;
}

const zodMessage = (error: z.ZodError) => `Entrée invalide : ${z.prettifyError(error)}`;

function scoreSummary(report: AtsReport) {
  return { score: report.score, keywordScore: report.keywordScore, issues: report.issues.map((i) => i.code) };
}

function scoreFor(state: AssistantState, cvId: string, offer: JobOffer, now: Date): AtsReport {
  const cv = state.cvs.find((c) => c.id === cvId);
  if (!cv) throw new Error(`CV inconnu : ${cvId}`);
  return scoreCv({ cv, library: state.library, offer, vars: cvVars(), overflowsOnePage: false, now });
}

const scorableOffer = (offer: JobOffer | undefined): offer is JobOffer => !!offer?.criteria?.length;

function getCv({ input }: ToolContext): ToolOutcome {
  const cv = input.state.cvs.find((c) => c.id === input.cvId);
  if (!cv) return { content: `CV inconnu : ${input.cvId}`, isError: true };
  const outline = cvOutline(cv, input.state.library);
  if (!scorableOffer(input.offer)) return { content: `${outline}\n\nScore ATS : indisponible (aucune offre liée avec des critères).` };
  const report = scoreFor(input.state, cv.id, input.offer, input.now);
  const summary = {
    ...scoreSummary(report),
    capped: report.capped,
    issues: report.issues,
    criteria: report.results.map((r) => ({
      label: r.criterion.label,
      importance: r.criterion.importance,
      credit: r.credit,
      zones: r.zones,
    })),
  };
  return { content: `${outline}\n\nScore ATS : ${JSON.stringify(summary)}` };
}

function scoreDraft({ input }: ToolContext, raw: unknown): ToolOutcome {
  const parsed = ScoreDraftInputSchema.safeParse(raw);
  if (!parsed.success) return { content: zodMessage(parsed.error), isError: true };
  const body: ProposalBody = parsed.data.body;
  const draft: Proposal = {
    id: 'draft',
    cvId: input.cvId,
    createdAt: input.now.toISOString(),
    rationale: '',
    usesChatFacts: false,
    body,
    fingerprints: {},
  };
  const errors = validateProposal(draft, input.state);
  if (!scorableOffer(input.offer)) {
    return { content: JSON.stringify({ before: null, after: null, errors, note: 'Score indisponible : aucune offre liée avec des critères.' }) };
  }
  const before = scoreSummary(scoreFor(input.state, input.cvId, input.offer, input.now));
  let after = null;
  if (errors.length === 0) {
    let counter = 0;
    const applied = applyProposal(input.state, draft, {
      newId: () => `draft-${++counter}`,
      today: input.now.toISOString().slice(0, 10),
    });
    after = scoreSummary(scoreFor(applied.state, input.cvId, input.offer, input.now));
  }
  return { content: JSON.stringify({ before, after, errors }) };
}

function propose({ input }: ToolContext, raw: unknown): ToolOutcome {
  const parsed = ProposeInputSchema.safeParse(raw);
  if (!parsed.success) return { content: zodMessage(parsed.error), isError: true };
  const { rationale, usesChatFacts, alternativeGroup } = parsed.data;
  const body: ProposalBody = parsed.data.body;
  const cv = input.state.cvs.find((c) => c.id === input.cvId);
  if (!cv) return { content: `CV inconnu : ${input.cvId}`, isError: true };
  const draft: Omit<Proposal, 'fingerprints'> = {
    id: newId(),
    cvId: input.cvId,
    createdAt: input.now.toISOString(),
    rationale,
    usesChatFacts,
    ...(alternativeGroup !== undefined ? { alternativeGroup } : {}),
    body,
  };
  const errors = validateProposal(draft, input.state);
  if (errors.length > 0) return { content: `Proposition refusée :\n- ${errors.join('\n- ')}`, isError: true };
  const proposal: Proposal = { ...draft, fingerprints: fingerprintsFor(body, cv, input.state) };
  return { content: 'Proposition affichée à Kevin, en attente de sa validation.', proposal };
}

export const EVALUATION_SUGGESTED = 'Suggestion affichée à Kevin';

function suggestEvaluation(ctx: ToolContext): ToolOutcome {
  if (!ctx.evaluationSuggested) {
    ctx.evaluationSuggested = true;
    ctx.input.onEvaluationSuggested?.();
  }
  return { content: EVALUATION_SUGGESTED };
}

const TOOL_HANDLERS: Record<string, (ctx: ToolContext, raw: unknown) => ToolOutcome> = {
  get_cv: getCv,
  score_draft: scoreDraft,
  propose,
  suggest_evaluation: suggestEvaluation,
};

function runTool(ctx: ToolContext, block: Anthropic.Beta.BetaToolUseBlock): ToolOutcome {
  const handler = TOOL_HANDLERS[block.name];
  if (!handler) return { content: `Outil inconnu : ${block.name}`, isError: true };
  try {
    return handler(ctx, block.input);
  } catch (error) {
    return { content: `Erreur de l'outil ${block.name} : ${error instanceof Error ? error.message : String(error)}`, isError: true };
  }
}

// --- loop ---

function defaultClient(apiKey: string): StreamingClient {
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
}

/**
 * One message from Kevin: calls the model, runs the tools it asks for and calls it again with
 * their results, until it ends its turn or MAX_TOOL_CALLS tool calls have run.
 */
export async function runAssistantTurn(input: TurnInput): Promise<TurnResult> {
  if (!input.apiKey.trim()) throw new ExtractionError('noApiKey');
  const client = input.client ?? defaultClient(input.apiKey);
  const system = buildSystem(input.rules, input.state, input.offer);
  const messages = historyToMessages([
    ...input.history,
    { id: '', role: 'user', text: input.userText, createdAt: input.now.toISOString() },
  ]);
  const ctx: ToolContext = { input, evaluationSuggested: false };
  const proposals: Proposal[] = [];
  let text = '';
  let toolCalls = 0;

  for (;;) {
    let response: Anthropic.Beta.BetaMessage;
    try {
      const stream = client.beta.messages.stream({
        model: input.model,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system,
        tools: TOOLS,
        messages,
      });
      // A new call's text starts a new paragraph after the text of the earlier calls.
      let separate = text !== '';
      stream.on('text', (delta) => {
        if (separate) {
          separate = false;
          text += PARAGRAPH;
          input.onText(PARAGRAPH);
        }
        text += delta;
        input.onText(delta);
      });
      response = await stream.finalMessage();
    } catch (error) {
      throw toExtractionError(error);
    }

    if (response.stop_reason === 'refusal') throw new ExtractionError('refusal');
    const toolUses = response.content.filter((block) => block.type === 'tool_use');
    if (response.stop_reason !== 'tool_use' || toolUses.length === 0) return { text, proposals, stoppedAtLimit: false };

    messages.push({ role: 'assistant', content: response.content });
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const block of toolUses) {
      if (toolCalls >= MAX_TOOL_CALLS) break;
      toolCalls++;
      const outcome = runTool(ctx, block);
      if (outcome.proposal) {
        proposals.push(outcome.proposal);
        input.onProposal(outcome.proposal);
      }
      results.push({
        type: 'tool_result',
        tool_use_id: block.id,
        content: outcome.content,
        ...(outcome.isError ? { is_error: true } : {}),
      });
    }
    if (toolCalls >= MAX_TOOL_CALLS) return { text, proposals, stoppedAtLimit: true };
    messages.push({ role: 'user', content: results });
  }
}
