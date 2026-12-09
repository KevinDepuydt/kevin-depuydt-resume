import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';
import type { Cv, JobOffer, Library } from 'core/model';
import { ExtractionError, type MessagesClient } from 'core/ats/extract';
import {
  aggregateVerdicts,
  JUDGES,
  judgePrompt,
  runEvaluation,
  type JudgeVerdict,
} from 'core/assistant/evaluate';

type BetaMessage = Anthropic.Beta.BetaMessage;
type Params = Anthropic.Beta.MessageCreateParamsNonStreaming;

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
  sections: [{ kind: 'experience', items: [{ entryId: 'exp-0', variantId: 'exp-0-default' }] }],
  offerId: 'offer-1',
  updatedAt: '2026-01-01',
};

const offer: JobOffer = {
  id: 'offer-1',
  title: 'Développeur React',
  rawText: 'Nous cherchons un développeur React avec des tests automatisés.',
  lang: 'fr',
  criteria: [
    { id: 'c1', label: 'React', synonyms: [], category: 'hardSkill', importance: 'required' },
    { id: 'c2', label: 'Tests automatisés', synonyms: [], category: 'hardSkill', importance: 'required' },
    { id: 'c3', label: 'Figma', synonyms: [], category: 'hardSkill', importance: 'preferred' },
  ],
};

const verdict = (note: number, overrides: Partial<JudgeVerdict> = {}): JudgeVerdict => ({
  note,
  criteres: [
    { label: 'React', statut: 'prouvé', citation: 'Migration React.' },
    { label: 'Tests automatisés', statut: 'absent', citation: '' },
  ],
  signaux_negatifs: ['Formulations floues'],
  ameliorations: ['Chiffrer les résultats', 'Prouver les tests', 'Raccourcir'],
  ...overrides,
});

function message(stopReason: string, text: string): BetaMessage {
  return {
    id: 'msg',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    stop_reason: stopReason,
    content: [{ type: 'text', text }],
  } as unknown as BetaMessage;
}

const isJudgeCall = (params: Params): boolean => {
  const content = params.messages[0].content;
  return typeof content === 'string' && content.includes('=== CV ===');
};

const synthesisOutput = {
  signals: [{ text: 'Formulations floues', count: 5 }],
  improvements: [{ text: 'Chiffrer les résultats', count: 5 }],
};

/** Judge calls replay `judges` in order (one entry per call); synthesis calls return `synthesis`. */
function fakeClient(judges: (() => BetaMessage)[], synthesis: () => BetaMessage = () => message('end_turn', JSON.stringify(synthesisOutput))) {
  let judgeIndex = 0;
  const create = vi.fn(async (params: Params) => {
    if (isJudgeCall(params)) {
      const next = judges[judgeIndex++];
      if (!next) throw new Error('unexpected judge call');
      return next();
    }
    return synthesis();
  });
  const client: MessagesClient = { beta: { messages: { create } } };
  const judgeCalls = () => create.mock.calls.filter(([p]) => isJudgeCall(p)).length;
  const synthesisCalls = () => create.mock.calls.filter(([p]) => !isJudgeCall(p)).length;
  return { client, create, judgeCalls, synthesisCalls };
}

const ok = (v: JudgeVerdict) => () => message('end_turn', JSON.stringify(v));
const invalid = () => message('end_turn', '{ not json');

const now = new Date('2026-12-09T10:00:00.000Z');
const base = { apiKey: 'sk-test', model: 'claude-opus-5-5', offer, cv, library, now };

async function kindOf(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ExtractionError);
  return (error as ExtractionError).kind;
}

describe('aggregateVerdicts', () => {
  it('mean, population std dev (1 decimal), min, max', () => {
    const result = aggregateVerdicts([55, 64, 58, 62, 55].map((n) => verdict(n)), ['React']);
    expect(result).toMatchObject({ n: 5, mean: 58.8, stdDev: 3.7, min: 55, max: 64, unstable: false });
  });

  it('std dev above 10 → unstable', () => {
    const result = aggregateVerdicts([verdict(40), verdict(64)], []);
    expect(result.stdDev).toBe(12);
    expect(result.unstable).toBe(true);
  });

  it('agreement per required criterion, accent/case-insensitive, missing counts as absent', () => {
    const verdicts = [
      verdict(60),
      verdict(60, {
        criteres: [
          { label: 'react', statut: 'mentionné', citation: 'React' },
          { label: 'TESTS AUTOMATISES', statut: 'prouvé', citation: 'x' },
        ],
      }),
      verdict(60, { criteres: [] }),
    ];
    const result = aggregateVerdicts(verdicts, ['React', 'Tests automatisés']);
    expect(result.criteria).toEqual([
      { label: 'React', proved: 1, mentioned: 1, absent: 1 },
      { label: 'Tests automatisés', proved: 1, mentioned: 0, absent: 2 },
    ]);
  });
});

describe('judgePrompt', () => {
  it('holds the offer, the required criteria and the CV text, and no score or file name', () => {
    const prompt = judgePrompt('Offre React', ['React', 'Tests automatisés'], 'Kevin\nDéveloppeur React');
    expect(prompt).toContain('Tu es recruteur tech.');
    expect(prompt).toContain('=== OFFRE ===\nOffre React');
    expect(prompt).toContain('=== CRITÈRES REQUIS ===\nReact\nTests automatisés');
    expect(prompt).toContain('=== CV ===\nKevin\nDéveloppeur React');
    expect(prompt).not.toMatch(/score/i);
    expect(prompt).not.toMatch(/\.json|export|patch/i);
  });
});

describe('runEvaluation', () => {
  it('runs 5 judges then one synthesis call', async () => {
    const { client, create, judgeCalls, synthesisCalls } = fakeClient([55, 64, 58, 62, 55].map((n) => ok(verdict(n))));
    const onProgress = vi.fn();
    const result = await runEvaluation({ ...base, client, onProgress });

    expect(result).toMatchObject({ n: 5, total: JUDGES, mean: 58.8, stdDev: 3.7, min: 55, max: 64, unstable: false });
    expect(result.criteria).toEqual([
      { label: 'React', proved: 5, mentioned: 0, absent: 0 },
      { label: 'Tests automatisés', proved: 0, mentioned: 0, absent: 5 },
    ]);
    expect(result.signals).toEqual(synthesisOutput.signals);
    expect(result.improvements).toEqual(synthesisOutput.improvements);
    expect(result.evaluatedAt).toBe('2026-12-09T10:00:00.000Z');
    expect(judgeCalls()).toBe(5);
    expect(synthesisCalls()).toBe(1);
    expect(onProgress).toHaveBeenCalledTimes(5);
    expect(onProgress).toHaveBeenLastCalledWith(5, 5);

    const judgeParams = create.mock.calls.find(([p]) => isJudgeCall(p))![0];
    expect(judgeParams).toMatchObject({
      model: 'claude-opus-5-5',
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { format: { type: 'json_schema' } },
    });
    const prompt = judgeParams.messages[0].content as string;
    expect(prompt).toContain(offer.rawText);
    expect(prompt).toContain('React\nTests automatisés');
    expect(prompt).not.toContain('Figma');
    expect(prompt).toContain('Migration React.');
    expect(prompt).not.toContain('{{years}}');
  });

  it('a judge invalid twice → n = 4, total = 5 (6 judge calls + 1 synthesis)', async () => {
    const { client, judgeCalls, synthesisCalls } = fakeClient([
      invalid,
      ...[60, 60, 60, 60].map((n) => ok(verdict(n))),
      invalid,
    ]);
    const onProgress = vi.fn();
    const result = await runEvaluation({ ...base, client, onProgress });
    expect(result.n).toBe(4);
    expect(result.total).toBe(5);
    expect(judgeCalls()).toBe(6);
    expect(synthesisCalls()).toBe(1);
    expect(onProgress).toHaveBeenCalledTimes(5);
  });

  it('a judge retried once after max_tokens is counted when the retry is valid', async () => {
    const { client, judgeCalls } = fakeClient([
      () => message('max_tokens', '{"note": 5'),
      ...[60, 60, 60, 60].map((n) => ok(verdict(n))),
      ok(verdict(70)),
    ]);
    const result = await runEvaluation({ ...base, client });
    expect(result.n).toBe(5);
    expect(result.max).toBe(70);
    expect(judgeCalls()).toBe(6);
  });

  it('all judges invalid → invalidResponse, no synthesis', async () => {
    const { client, judgeCalls, synthesisCalls } = fakeClient(Array.from({ length: 10 }, () => invalid));
    expect(await kindOf(runEvaluation({ ...base, client }))).toBe('invalidResponse');
    expect(judgeCalls()).toBe(10);
    expect(synthesisCalls()).toBe(0);
  });

  it('empty key → noApiKey without calling the client', async () => {
    const { client, create } = fakeClient([]);
    expect(await kindOf(runEvaluation({ ...base, apiKey: ' ', client }))).toBe('noApiKey');
    expect(create).not.toHaveBeenCalled();
  });

  it('auth error is not retried and fails the evaluation', async () => {
    const { client } = fakeClient(
      Array.from({ length: 5 }, () => () => {
        throw new Anthropic.AuthenticationError(401, undefined, 'invalid x-api-key', new Headers());
      }),
    );
    expect(await kindOf(runEvaluation({ ...base, client }))).toBe('auth');
  });

  it('a judge failing with a network error is counted invalid, the others are kept → n = 4', async () => {
    const { client, judgeCalls, synthesisCalls } = fakeClient([
      () => {
        throw new Anthropic.APIConnectionError({ message: 'Connection error.' });
      },
      ...[60, 60, 60, 60].map((n) => ok(verdict(n))),
    ]);
    const onProgress = vi.fn();
    const result = await runEvaluation({ ...base, client, onProgress });
    expect(result.n).toBe(4);
    expect(result.total).toBe(5);
    expect(judgeCalls()).toBe(5);
    expect(synthesisCalls()).toBe(1);
    expect(onProgress).toHaveBeenCalledTimes(5);
  });

  it('every judge failing with a rate limit → invalidResponse', async () => {
    const { client, synthesisCalls } = fakeClient(
      Array.from({ length: 5 }, () => () => {
        throw new Anthropic.RateLimitError(429, undefined, 'rate limited', new Headers());
      }),
    );
    expect(await kindOf(runEvaluation({ ...base, client }))).toBe('invalidResponse');
    expect(synthesisCalls()).toBe(0);
  });

  it('synthesis counts are clamped to n, sorted desc and capped at 6', async () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ text: `s${i}`, count: i }));
    const { client } = fakeClient([60, 60, 60, 60, 60].map((n) => ok(verdict(n))), () =>
      message('end_turn', JSON.stringify({ signals: many, improvements: [{ text: 'trop', count: 9 }] })),
    );
    const result = await runEvaluation({ ...base, client });
    expect(result.signals.map((s) => s.text)).toEqual(['s7', 's6', 's5', 's4', 's3', 's2']);
    expect(result.signals[0].count).toBe(5);
    expect(result.improvements).toEqual([{ text: 'trop', count: 5 }]);
  });

  it('invalid synthesis → exact-text grouping fallback', async () => {
    const verdicts = [
      verdict(60, { signaux_negatifs: ['Formulations floues', 'CV dense'], ameliorations: ['Chiffrer'] }),
      verdict(60, { signaux_negatifs: ['formulations  FLOUES'], ameliorations: ['Chiffrer', 'Chiffrer'] }),
      verdict(60, { signaux_negatifs: [], ameliorations: ['Raccourcir'] }),
      verdict(60, { signaux_negatifs: ['CV dense'], ameliorations: ['Chiffrer'] }),
      verdict(60, { signaux_negatifs: ['Formulations floues'], ameliorations: [] }),
    ];
    const { client, synthesisCalls } = fakeClient(verdicts.map(ok), () => message('end_turn', '{ nope'));
    const result = await runEvaluation({ ...base, client });
    expect(synthesisCalls()).toBe(1);
    expect(result.signals).toEqual([
      { text: 'Formulations floues', count: 3 },
      { text: 'CV dense', count: 2 },
    ]);
    expect(result.improvements).toEqual([
      { text: 'Chiffrer', count: 3 },
      { text: 'Raccourcir', count: 1 },
    ]);
  });
});
