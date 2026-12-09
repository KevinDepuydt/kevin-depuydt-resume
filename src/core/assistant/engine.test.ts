import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';
import type { Cv, JobOffer, Library } from 'core/model';
import type { AssistantState, Proposal } from 'core/assistant/proposal';
import type { ChatMessage } from 'core/assistant/conversation';
import { MAX_TOOL_CALLS, runAssistantTurn, type StreamingClient, type TurnInput } from 'core/assistant/engine';
import { buildSystem, cvOutline, historyToMessages } from 'core/assistant/context';
import { ExtractionError } from 'core/ats/extract';

type BetaMessage = Anthropic.Beta.BetaMessage;
type StreamParams = Parameters<StreamingClient['beta']['messages']['stream']>[0];

const library: Library = {
  profile: {
    name: 'Kevin',
    contact: { email: 'k@example.com', phone: '0600', linkedin: 'l', github: 'g' },
    headlines: [
      {
        id: 'headline-default',
        name: 'Défaut',
        content: {
          fr: { title: 'Développeur Front-End', introduction: 'Développeur depuis {{years}} ans.' },
          en: { title: 'Front-End Developer', introduction: 'Developer for {{years}} years.' },
        },
      },
    ],
  },
  entries: [
    {
      id: 'exp-0',
      kind: 'experience',
      facts: { company: 'Axiome' },
      dossier: '## Contexte\nRefonte React.\n',
      variants: [
        {
          id: 'exp-0-default',
          name: 'Défaut',
          content: {
            fr: { title: 'Développeur React', date: '01/2024 - Aujourd\'hui', description: '', context: 'Axiome.', details: ['Migration React.'] },
            en: { title: 'React Developer', date: '01/2024 - Today', description: '', context: 'Axiome.', details: ['Migrated to React.'] },
          },
        },
      ],
    },
    { id: 'skill-0', kind: 'skill', facts: {}, variants: [{ id: 'skill-0-default', name: 'Défaut', content: { fr: { name: 'React' }, en: { name: 'React' } } }] },
  ],
};

const cv: Cv = {
  id: 'cv1',
  name: 'CV React',
  lang: 'fr',
  theme: 'default',
  template: 'modern',
  showPhoto: false,
  headlineVariantId: 'headline-default',
  sections: [
    { kind: 'experience', items: [{ entryId: 'exp-0', variantId: 'exp-0-default' }] },
    { kind: 'skill', items: [{ entryId: 'skill-0', variantId: 'skill-0-default' }] },
  ],
  offerId: 'offer-1',
  updatedAt: '2026-01-01',
};

const offer: JobOffer = {
  id: 'offer-1',
  title: 'Développeur Front-End React Senior',
  rawText: 'Nous cherchons un développeur React.',
  lang: 'fr',
  criteria: [{ id: 'c1', label: 'React', synonyms: [], category: 'hardSkill', importance: 'required' }],
};

const state = (): AssistantState => structuredClone({ library, cvs: [cv] });

let blockCounter = 0;
const textBlock = (text: string) => ({ type: 'text', text, citations: null });
const toolUse = (name: string, input: unknown) => ({ type: 'tool_use', id: `toolu_${++blockCounter}`, name, input });

function message(stopReason: string, content: unknown[]): BetaMessage {
  return {
    id: 'msg',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    stop_reason: stopReason,
    content,
  } as unknown as BetaMessage;
}

/** Replays scripted responses; emits each text block as two deltas. */
function scriptedClient(responses: Array<BetaMessage | (() => never)>) {
  const calls: StreamParams[] = [];
  const stream = vi.fn((params: StreamParams) => {
    calls.push(structuredClone(params));
    const next = responses.shift();
    if (!next) throw new Error('no more scripted responses');
    const listeners: Array<(delta: string) => void> = [];
    return {
      on(_event: 'text', cb: (delta: string) => void) {
        listeners.push(cb);
        return this;
      },
      async finalMessage() {
        const response = typeof next === 'function' ? next() : next;
        for (const block of response.content) {
          if (block.type !== 'text') continue;
          const half = Math.ceil(block.text.length / 2);
          for (const delta of [block.text.slice(0, half), block.text.slice(half)]) listeners.forEach((cb) => cb(delta));
        }
        return response;
      },
    };
  });
  const client: StreamingClient = { beta: { messages: { stream } } };
  return { client, stream, calls };
}

function turn(client: StreamingClient, over: Partial<TurnInput> = {}) {
  const proposals: Proposal[] = [];
  const deltas: string[] = [];
  const input: TurnInput = {
    apiKey: 'sk-test',
    model: 'claude-opus-5-5',
    client,
    rules: '# Règles de rédaction\nPas de bourrage.',
    state: state(),
    cvId: 'cv1',
    offer,
    history: [],
    userText: 'Améliore l\'expérience Axiome',
    now: new Date('2026-12-09T10:00:00Z'),
    onText: (delta) => deltas.push(delta),
    onProposal: (p) => proposals.push(p),
    ...over,
  };
  return { promise: runAssistantTurn(input), proposals, deltas };
}

const validBody = {
  type: 'entryVariant',
  entryId: 'exp-0',
  content: {
    fr: { title: 'Développeur React', date: '01/2024 - Aujourd\'hui', description: '', context: 'Axiome.', details: ['Migration vers React.'] },
    en: { title: 'React Developer', date: '01/2024 - Today', description: '', context: 'Axiome.', details: ['Migrated to React.'] },
  },
};

const toolResults = (params: StreamParams) => {
  const last = params.messages[params.messages.length - 1];
  expect(last.role).toBe('user');
  return last.content as Anthropic.Beta.BetaToolResultBlockParam[];
};

const resultText = (result: Anthropic.Beta.BetaToolResultBlockParam) =>
  typeof result.content === 'string' ? result.content : JSON.stringify(result.content);

describe('runAssistantTurn', () => {
  it('text-only answer: gathers the deltas, no proposal', async () => {
    const { client, calls } = scriptedClient([message('end_turn', [textBlock('Bonjour Kevin.')])]);
    const { promise, proposals, deltas } = turn(client);
    const result = await promise;

    expect(result).toEqual({ text: 'Bonjour Kevin.', proposals: [], stoppedAtLimit: false });
    expect(deltas.join('')).toBe('Bonjour Kevin.');
    expect(deltas.length).toBeGreaterThan(1);
    expect(proposals).toEqual([]);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: [{ role: 'user', content: 'Améliore l\'expérience Axiome' }],
    });
    expect(calls[0].tools?.map((t) => (t as { name: string }).name).sort()).toEqual(['get_cv', 'propose', 'score_draft', 'suggest_evaluation']);
  });

  it('valid propose then text: emits a proposal and sends a non-error tool_result', async () => {
    const { client, calls } = scriptedClient([
      message('tool_use', [textBlock('Voici une proposition. '), toolUse('propose', { rationale: 'Met React en avant.', usesChatFacts: false, body: validBody })]),
      message('end_turn', [textBlock('À toi de valider.')]),
    ]);
    const { promise, proposals } = turn(client);
    const result = await promise;

    expect(proposals).toHaveLength(1);
    const [p] = proposals;
    expect(p).toMatchObject({ cvId: 'cv1', rationale: 'Met React en avant.', usesChatFacts: false, createdAt: '2026-12-09T10:00:00.000Z' });
    expect(p.id).toEqual(expect.any(String));
    expect(p.fingerprints).toHaveProperty('exp-0/exp-0-default');
    expect(result.proposals).toEqual(proposals);
    expect(result.text).toBe('Voici une proposition. \n\nÀ toi de valider.');
    expect(result.stoppedAtLimit).toBe(false);

    expect(calls).toHaveLength(2);
    const [res] = toolResults(calls[1]);
    expect(res.is_error).toBeFalsy();
    expect(resultText(res)).toContain('en attente de sa validation');
    const assistant = calls[1].messages[calls[1].messages.length - 2];
    expect(assistant.role).toBe('assistant');
  });

  it('separates the texts of two API calls with a blank line, in the deltas too', async () => {
    const { client } = scriptedClient([
      message('tool_use', [textBlock('Je regarde.'), toolUse('get_cv', {})]),
      message('end_turn', [textBlock('Voilà.')]),
    ]);
    const { promise, deltas } = turn(client);
    const result = await promise;
    expect(result.text).toBe('Je regarde.\n\nVoilà.');
    expect(deltas.join('')).toBe(result.text);
  });

  it('adds no separator when the earlier calls had no text', async () => {
    const { client } = scriptedClient([message('tool_use', [toolUse('get_cv', {})]), message('end_turn', [textBlock('Voilà.')])]);
    const { promise, deltas } = turn(client);
    expect((await promise).text).toBe('Voilà.');
    expect(deltas.join('')).toBe('Voilà.');
  });

  it('propose on an unknown entry: is_error tool_result, no proposal', async () => {
    const { client, calls } = scriptedClient([
      message('tool_use', [toolUse('propose', { rationale: 'R.', usesChatFacts: false, body: { ...validBody, entryId: 'exp-404' } })]),
      message('end_turn', [textBlock('Désolé.')]),
    ]);
    const { promise, proposals } = turn(client);
    await promise;
    expect(proposals).toEqual([]);
    const [res] = toolResults(calls[1]);
    expect(res.is_error).toBe(true);
    expect(resultText(res)).toContain('Entrée inconnue');
  });

  it('usesChatFacts without a dossier part: is_error', async () => {
    const { client, calls } = scriptedClient([
      message('tool_use', [toolUse('propose', { rationale: 'R.', usesChatFacts: true, body: validBody })]),
      message('end_turn', [textBlock('Ok.')]),
    ]);
    const { promise, proposals } = turn(client);
    await promise;
    expect(proposals).toEqual([]);
    expect(toolResults(calls[1])[0].is_error).toBe(true);
  });

  it('malformed propose input: is_error, the turn goes on', async () => {
    const { client, calls } = scriptedClient([
      message('tool_use', [toolUse('propose', { rationale: 'R.', body: { type: 'entryVariant', entryId: 'exp-0', content: 'oops' } })]),
      message('end_turn', [textBlock('Ok.')]),
    ]);
    const { promise, proposals } = turn(client);
    await promise;
    expect(proposals).toEqual([]);
    expect(toolResults(calls[1])[0].is_error).toBe(true);
  });

  it('unknown tool: is_error', async () => {
    const { client, calls } = scriptedClient([
      message('tool_use', [toolUse('delete_everything', {})]),
      message('end_turn', [textBlock('Ok.')]),
    ]);
    await turn(client).promise;
    expect(toolResults(calls[1])[0].is_error).toBe(true);
  });

  it('get_cv returns the outline and the score', async () => {
    const { client, calls } = scriptedClient([message('tool_use', [toolUse('get_cv', {})]), message('end_turn', [textBlock('Ok.')])]);
    await turn(client).promise;
    const [res] = toolResults(calls[1]);
    expect(res.is_error).toBeFalsy();
    expect(resultText(res)).toContain('exp-0-default');
    expect(resultText(res)).toMatch(/score/i);
  });

  it('score_draft returns the score before and after, without emitting a proposal', async () => {
    const { client, calls } = scriptedClient([
      message('tool_use', [toolUse('score_draft', { body: validBody })]),
      message('end_turn', [textBlock('Ok.')]),
    ]);
    const { promise, proposals } = turn(client);
    await promise;
    expect(proposals).toEqual([]);
    const [res] = toolResults(calls[1]);
    expect(res.is_error).toBeFalsy();
    const parsed = JSON.parse(resultText(res));
    expect(parsed.before.score).toEqual(expect.any(Number));
    expect(parsed.after.score).toEqual(expect.any(Number));
    expect(parsed.errors).toEqual([]);
  });

  it('propose with a newEntry, alone or in a group: accepted, absent fingerprint', async () => {
    const newEntry = {
      type: 'newEntry',
      kind: 'softSkill',
      facts: {},
      content: { fr: { label: 'Autonomie' }, en: { label: 'Autonomy' } },
      addToCv: true,
      position: 0,
    };
    const { client, calls } = scriptedClient([
      message('tool_use', [
        toolUse('propose', { rationale: 'R.', usesChatFacts: false, body: newEntry }),
        toolUse('propose', { rationale: 'R.', usesChatFacts: false, body: { type: 'group', parts: [newEntry, validBody] } }),
        toolUse('score_draft', { body: newEntry }),
      ]),
      message('end_turn', [textBlock('Ok.')]),
    ]);
    const { promise, proposals } = turn(client);
    await promise;
    expect(proposals).toHaveLength(2);
    expect(proposals[0].fingerprints).toEqual({ 'new/softSkill/autonomie': 'absent' });
    const results = toolResults(calls[1]);
    expect(results.map((r) => r.is_error ?? false)).toEqual([false, false, false]);
    expect(JSON.parse(resultText(results[2])).errors).toEqual([]);
  });

  it('propose with a new experience carrying its dossier: chat facts recorded, accepted', async () => {
    const body = {
      type: 'newEntry',
      kind: 'experience',
      facts: { company: 'Globex' },
      content: { fr: { title: 'Développeur React', date: '2019' }, en: { title: 'React Developer', date: '2019' } },
      addToCv: true,
      dossier: '## Projets\n- Refonte.\n',
    };
    const { client, calls } = scriptedClient([
      message('tool_use', [toolUse('propose', { rationale: 'R.', usesChatFacts: true, body })]),
      message('end_turn', [textBlock('Ok.')]),
    ]);
    const { promise, proposals } = turn(client);
    await promise;
    expect(proposals).toHaveLength(1);
    expect(toolResults(calls[1])[0].is_error).toBeFalsy();
  });

  it('propose with an invalid newEntry: is_error', async () => {
    const { client, calls } = scriptedClient([
      message('tool_use', [
        toolUse('propose', {
          rationale: 'R.',
          usesChatFacts: false,
          body: { type: 'newEntry', kind: 'softSkill', facts: {}, content: { fr: { label: '' }, en: { label: '' } }, addToCv: true },
        }),
        toolUse('propose', { rationale: 'R.', usesChatFacts: false, body: { type: 'newEntry', kind: 'planet', facts: {}, content: {}, addToCv: true } }),
      ]),
      message('end_turn', [textBlock('Ok.')]),
    ]);
    const { promise, proposals } = turn(client);
    await promise;
    expect(proposals).toEqual([]);
    expect(toolResults(calls[1]).map((r) => r.is_error)).toEqual([true, true]);
  });

  it('the propose JSON schema accepts newEntry, alone and in a group', async () => {
    const { client, calls } = scriptedClient([message('end_turn', [textBlock('Ok.')])]);
    await turn(client).promise;
    const propose = calls[0].tools!.find((t) => (t as { name: string }).name === 'propose') as { input_schema: { properties: { body: { anyOf: { properties: { type: { const?: string }; parts?: { items: { anyOf: { properties: { type: { const: string } } }[] } } } }[] } } } };
    const body = propose.input_schema.properties.body.anyOf;
    expect(body.map((b) => b.properties.type.const)).toContain('newEntry');
    const group = body.find((b) => b.properties.type.const === 'group')!;
    expect(group.properties.parts!.items.anyOf.map((b) => b.properties.type.const)).toContain('newEntry');
  });

  it(`stops after ${MAX_TOOL_CALLS} tool calls`, async () => {
    const responses = Array.from({ length: 9 }, () => message('tool_use', [toolUse('get_cv', {})]));
    const { client, calls } = scriptedClient(responses);
    const result = await turn(client).promise;
    expect(MAX_TOOL_CALLS).toBe(8);
    expect(result.stoppedAtLimit).toBe(true);
    expect(calls).toHaveLength(8);
  });

  it('empty key → noApiKey without calling the client', async () => {
    const { client, stream } = scriptedClient([]);
    const error = await turn(client, { apiKey: '  ' }).promise.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ExtractionError);
    expect((error as ExtractionError).kind).toBe('noApiKey');
    expect(stream).not.toHaveBeenCalled();
  });

  it('SDK authentication error → auth', async () => {
    const { client } = scriptedClient([
      () => {
        throw new Anthropic.AuthenticationError(401, undefined, 'invalid x-api-key', new Headers());
      },
    ]);
    const error = await turn(client).promise.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ExtractionError);
    expect((error as ExtractionError).kind).toBe('auth');
  });

  it('refusal → refusal', async () => {
    const { client } = scriptedClient([message('refusal', [])]);
    const error = await turn(client).promise.catch((e: unknown) => e);
    expect((error as ExtractionError).kind).toBe('refusal');
  });
});

describe('buildSystem', () => {
  it('two blocks, cache_control on the second, which holds the library and the offer', () => {
    const blocks = buildSystem('# Règles\nRÈGLE-UNIQUE', state(), offer);
    expect(blocks).toHaveLength(2);
    expect(blocks[0].cache_control).toBeFalsy();
    expect(blocks[0].text).toContain('RÈGLE-UNIQUE');
    expect(blocks[1].cache_control).toEqual({ type: 'ephemeral' });
    expect(blocks[1].text).toContain('exp-0');
    expect(blocks[1].text).toContain('Refonte React.');
    expect(blocks[1].text).toContain('Développeur Front-End React Senior');
  });

  it('works without an offer', () => {
    const blocks = buildSystem('r', state(), undefined);
    expect(blocks[1].text).toContain('exp-0');
  });
});

describe('cvOutline', () => {
  it('lists sections in order with entry and variant ids and printed fields', () => {
    const outline = cvOutline(cv, library);
    expect(outline.indexOf('exp-0')).toBeLessThan(outline.indexOf('skill-0'));
    expect(outline).toContain('exp-0-default');
    expect(outline).toContain('Migration React.');
    expect(outline).toContain('Développeur Front-End');
  });
});

describe('historyToMessages', () => {
  it('rebuilds user/assistant turns and summarises proposals', () => {
    const proposal: Proposal = {
      id: 'p1',
      cvId: 'cv1',
      createdAt: '2026-12-09T10:00:00Z',
      rationale: 'R.',
      usesChatFacts: false,
      body: validBody as Proposal['body'],
      fingerprints: {},
    };
    const history: ChatMessage[] = [
      { id: 'm1', role: 'user', text: 'Bonjour', createdAt: 't' },
      { id: 'm2', role: 'assistant', text: 'Voici.', createdAt: 't' },
      { id: 'm3', role: 'proposal', proposal, status: 'applied', createdAt: 't' },
      { id: 'm4', role: 'error', text: 'boom', createdAt: 't' },
      { id: 'm5', role: 'user', text: 'Merci', createdAt: 't' },
    ];
    const messages = historyToMessages(history);
    expect(messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(JSON.stringify(messages[1].content)).toContain('[Proposition p1 (entryVariant, exp-0) : applied]');
    const summary = messages[1].content as string;
    expect(summary).toContain('[Proposition p1 (entryVariant, exp-0) : applied] R. — contenu : ');
    expect(summary).toContain(JSON.stringify(validBody));
    expect(JSON.stringify(messages[1].content)).toContain('Voici.');
  });
});

describe('suggest_evaluation', () => {
  it('calls onEvaluationSuggested once per turn and answers with a plain result', async () => {
    const { client, calls } = scriptedClient([
      message('tool_use', [toolUse('suggest_evaluation', {})]),
      message('tool_use', [toolUse('suggest_evaluation', {})]),
      message('end_turn', [textBlock('Ok.')]),
    ]);
    const onEvaluationSuggested = vi.fn();
    await turn(client, { onEvaluationSuggested }).promise;
    expect(onEvaluationSuggested).toHaveBeenCalledTimes(1);
    for (const call of [calls[1], calls[2]]) {
      const [res] = toolResults(call);
      expect(res.is_error).toBeFalsy();
      expect(resultText(res)).toBe('Suggestion affichée à Kevin');
    }
  });

  it('is declared without parameters and counts toward the tool-call limit', async () => {
    const { client, calls } = scriptedClient(
      Array.from({ length: 9 }, () => message('tool_use', [toolUse('suggest_evaluation', {})])),
    );
    const result = await turn(client).promise;
    expect(result.stoppedAtLimit).toBe(true);
    expect(calls).toHaveLength(MAX_TOOL_CALLS);
    const tool = calls[0].tools!.find((t) => 'name' in t && t.name === 'suggest_evaluation') as Anthropic.Beta.BetaTool;
    expect(tool.input_schema).toEqual({ type: 'object', properties: {}, additionalProperties: false });
  });
});

describe('historyToMessages with evaluations', () => {
  it('summarises an evaluation as an assistant message and ignores suggestions', () => {
    const history: ChatMessage[] = [
      { id: 'm1', role: 'user', text: 'Évalue', createdAt: 't' },
      { id: 'm2', role: 'evaluationSuggestion', createdAt: 't' },
      {
        id: 'm3',
        role: 'evaluation',
        createdAt: 't',
        result: {
          n: 4,
          total: 5,
          mean: 58.8,
          stdDev: 3.7,
          min: 55,
          max: 64,
          unstable: false,
          criteria: [],
          signals: [{ text: 'Flou', count: 2 }],
          improvements: [
            { text: 'Chiffrer les résultats', count: 3 },
            { text: 'Préciser GraphQL', count: 2 },
          ],
          evaluatedAt: '2026-12-09T10:00:00.000Z',
        },
      },
    ];
    const messages = historyToMessages(history);
    expect(messages).toEqual([
      { role: 'user', content: 'Évalue' },
      {
        role: 'assistant',
        content: '[Évaluation recruteurs : moyenne 58,8 ± 3,7, n = 4/5] Améliorations : Chiffrer les résultats ; Préciser GraphQL',
      },
    ]);
  });
});
