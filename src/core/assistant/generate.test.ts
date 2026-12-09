import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';
import type { Cv, JobOffer, Library } from 'core/model';
import { ExtractionError, type MessagesClient } from 'core/ats/extract';
import { validatePatch, variantHash } from 'core/patch';
import { MAX_SCORE_ROUNDS, runGeneration, type GenerationProgress } from 'core/assistant/generate';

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
      dossier: '## Projets\nMigration vers React.',
      variants: [
        {
          id: 'exp-0-default',
          name: 'Défaut',
          content: {
            fr: { title: 'Développeur', date: "01/2024 - Aujourd'hui", description: '', context: 'Axiome.', details: ['Migration.'] },
            en: { title: 'Developer', date: '01/2024 - Today', description: '', context: 'Axiome.', details: ['Migration.'] },
          },
        },
      ],
    },
    {
      id: 'skill-0',
      kind: 'skill',
      facts: {},
      variants: [{ id: 'skill-0-default', name: 'Défaut', content: { fr: { label: 'React, CSS' }, en: { label: 'React, CSS' } } }],
    },
    {
      id: 'edu-0',
      kind: 'education',
      facts: { school: 'IUT' },
      variants: [{ id: 'edu-0-default', name: 'Défaut', content: { fr: { diploma: 'DUT' }, en: { diploma: 'DUT' } } }],
    },
  ],
};

const offer: JobOffer = {
  id: 'offer-1',
  title: 'Développeur React (H/F) - CDI - Bordeaux',
  rawText: 'Nous cherchons un développeur React.',
  lang: 'fr',
  criteria: [{ id: 'c1', label: 'React', synonyms: [], category: 'hardSkill', importance: 'required' }],
};

const existingCv: Cv = {
  id: 'cv1',
  name: 'CV',
  lang: 'fr',
  theme: 'default',
  template: 'modern',
  showPhoto: false,
  headlineVariantId: 'headline-default',
  sections: [],
  updatedAt: '2026-01-01',
};

const now = new Date('2026-12-09T10:00:00.000Z');
const NAME = 'ATS · Développeur React · 2026-12-09';

/** A valid draft: new headline (temporary id), new exp-0 variant (temporary id), reused skill-0 and edu-0. */
const draft = (overrides: Record<string, unknown> = {}) => ({
  headlineVariants: [
    {
      id: 'new-h',
      content: {
        fr: { title: 'Développeur React', introduction: 'Développeur React depuis {{years}} ans.' },
        en: { title: 'React Developer', introduction: 'React developer for {{years}} years.' },
      },
    },
  ],
  entryVariants: [
    {
      entryId: 'exp-0',
      variant: {
        id: 'new-1',
        name: 'ignored',
        content: {
          fr: { title: 'Développeur React', date: "01/2024 - Aujourd'hui", description: '', context: 'Axiome.', details: ['Migration vers React.'] },
          en: { title: 'React Developer', date: '01/2024 - Today', description: '', context: 'Axiome.', details: ['Migrated to React.'] },
        },
      },
    },
  ],
  cv: {
    name: 'ignored',
    lang: 'fr',
    headlineVariantId: 'new-h',
    sections: [
      { kind: 'experience', items: [{ entryId: 'exp-0', variantId: 'new-1' }] },
      { kind: 'skill', items: [{ entryId: 'skill-0', variantId: 'skill-0-default' }] },
      { kind: 'education', items: [{ entryId: 'edu-0', variantId: 'edu-0-default' }] },
    ],
  },
  note: 'Critère non couvert : aucun.',
  ...overrides,
});

let toolId = 0;
function toolUse(name: string, input: unknown): BetaMessage {
  return {
    id: 'msg',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    stop_reason: 'tool_use',
    content: [{ type: 'tool_use', id: `tu-${++toolId}`, name, input }],
  } as unknown as BetaMessage;
}

function endTurn(text = 'Fini.'): BetaMessage {
  return {
    id: 'msg',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    stop_reason: 'end_turn',
    content: [{ type: 'text', text }],
  } as unknown as BetaMessage;
}

/** Replays `script` in order; keeps a deep copy of each call's params. */
function fakeClient(script: (() => BetaMessage)[], onCall?: (index: number) => void) {
  const calls: Params[] = [];
  const create = vi.fn(async (params: Params) => {
    calls.push(structuredClone(params));
    onCall?.(calls.length - 1);
    const next = script[calls.length - 1];
    if (!next) throw new Error('unexpected call');
    return next();
  });
  const client: MessagesClient = { beta: { messages: { create } } };
  return { client, create, calls };
}

type ToolResult = { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean };

/** Tool results sent with the call at `index`. */
const resultsOf = (calls: Params[], index: number): ToolResult[] => {
  const last = calls[index].messages[calls[index].messages.length - 1];
  return last.content as ToolResult[];
};

const base = { apiKey: 'sk-test', model: 'claude-opus-5-5', rules: 'RÈGLES DE RÉDACTION', library, cvs: [existingCv], offers: [offer], offer, now };

async function errorOf(promise: Promise<unknown>): Promise<ExtractionError> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ExtractionError);
  return error as ExtractionError;
}

describe('runGeneration', () => {
  it('one score round then submit → a valid patch with ats- ids, cvId, names and hashes of reused variants', async () => {
    const { client, calls } = fakeClient([() => toolUse('score_patch', draft()), () => toolUse('submit_patch', draft())]);
    const progress: GenerationProgress[] = [];
    const patch = await runGeneration({ ...base, client, onProgress: (p) => progress.push(p) });

    expect(validatePatch(patch, { library, cvs: [existingCv], offers: [offer] }).errors).toEqual([]);
    expect(patch).toMatchObject({
      kind: 'cv-factory-patch',
      schemaVersion: 1,
      createdAt: now.toISOString(),
      offerId: 'offer-1',
      note: 'Critère non couvert : aucun.',
      base: { exportedAt: now.toISOString() },
    });
    const [cv] = patch.cvs;
    expect(patch.cvs).toHaveLength(1);
    expect(cv).toMatchObject({
      name: NAME,
      lang: 'fr',
      theme: 'default',
      template: 'modern',
      showPhoto: false,
      offerId: 'offer-1',
      updatedAt: now.toISOString(),
    });
    expect(cv.id).toMatch(/^ats-/);

    const [headline] = patch.headlineVariants;
    expect(headline.id).toMatch(/^ats-/);
    expect(headline).toMatchObject({ name: NAME, cvId: cv.id });
    expect(cv.headlineVariantId).toBe(headline.id);

    const [{ entryId, variant }] = patch.entryVariants;
    expect(entryId).toBe('exp-0');
    expect(variant.id).toMatch(/^ats-/);
    expect(variant).toMatchObject({ name: NAME, cvId: cv.id });
    expect(cv.sections[0]).toEqual({ kind: 'experience', items: [{ entryId: 'exp-0', variantId: variant.id }] });

    expect(patch.base.variantHashes).toEqual({
      'skill-0/skill-0-default': variantHash(library.entries[1].variants[0]),
      'edu-0/edu-0-default': variantHash(library.entries[2].variants[0]),
    });

    expect(progress[0]).toEqual({ step: 'reading' });
    expect(progress[1]).toMatchObject({ step: 'round', round: 1 });
    const round = progress[1] as Extract<GenerationProgress, { step: 'round' }>;
    expect(round.score).toBeGreaterThan(0);
    expect(round.words).toBeGreaterThan(0);
    expect(progress[2]).toEqual({ step: 'finalizing' });
    expect(progress).toHaveLength(3);

    const scoreResult = JSON.parse(resultsOf(calls, 1)[0].content);
    expect(scoreResult).toMatchObject({ errors: [], score: round.score, words: round.words });
    expect(scoreResult.results).toEqual([{ label: 'React', importance: 'required', credit: 1 }]);
    expect(Array.isArray(scoreResult.issues)).toBe(true);
  });

  it('system: rules and a cached data block with the library, dossiers, offer and existing CVs', async () => {
    const { client, calls } = fakeClient([() => toolUse('submit_patch', draft())]);
    await runGeneration({ ...base, client });
    const system = calls[0].system as Anthropic.Beta.BetaTextBlockParam[];
    expect(system[0].text).toContain('RÈGLES DE RÉDACTION');
    expect(system[1].cache_control).toEqual({ type: 'ephemeral' });
    expect(system[1].text).toContain('Migration vers React.');
    expect(system[1].text).toContain('offer-1');
    expect(system[1].text).toContain('cv1');
    expect(calls[0].tools?.map((t) => (t as { name: string }).name)).toEqual(['score_patch', 'submit_patch']);
  });

  it('invalid submit (unknown entry) → is_error, the model fixes it, final patch valid', async () => {
    const bad = draft({
      entryVariants: [{ entryId: 'exp-unknown', variant: { id: 'new-x', content: { fr: { title: 'x' }, en: { title: 'x' } } } }],
      cv: { ...draft().cv, sections: [{ kind: 'experience', items: [{ entryId: 'exp-unknown', variantId: 'new-x' }] }] },
    });
    const { client, calls } = fakeClient([() => toolUse('submit_patch', bad), () => toolUse('submit_patch', draft())]);
    const patch = await runGeneration({ ...base, client });

    const [result] = resultsOf(calls, 1);
    expect(result.is_error).toBe(true);
    expect(result.content).toContain('Entrée inconnue : exp-unknown');
    expect(validatePatch(patch, { library, cvs: [existingCv], offers: [offer] }).errors).toEqual([]);
  });

  it(`refuses a score_patch beyond ${MAX_SCORE_ROUNDS} rounds`, async () => {
    const score = () => toolUse('score_patch', draft());
    const { client, calls } = fakeClient([score, score, score, score, () => toolUse('submit_patch', draft())]);
    const progress: GenerationProgress[] = [];
    await runGeneration({ ...base, client, onProgress: (p) => progress.push(p) });

    expect(resultsOf(calls, 3)[0].is_error).toBeUndefined();
    const [fourth] = resultsOf(calls, 4);
    expect(fourth.is_error).toBe(true);
    expect(fourth.content).toBe('Plus de tour de score : soumets le patch');
    expect(progress.filter((p) => p.step === 'round').map((p) => (p as { round: number }).round)).toEqual([1, 2, 3]);
  });

  it('already aborted signal → Annulé, no API call', async () => {
    const { client, create } = fakeClient([() => toolUse('submit_patch', draft())]);
    const controller = new AbortController();
    controller.abort();
    const error = await errorOf(runGeneration({ ...base, client, signal: controller.signal }));
    expect(error.kind).toBe('network');
    expect(error.message).toBe('Annulé');
    expect(create).not.toHaveBeenCalled();
  });

  it('signal aborted during a call → Annulé, no further call', async () => {
    const controller = new AbortController();
    const { client, create } = fakeClient(
      [() => toolUse('score_patch', draft()), () => toolUse('submit_patch', draft())],
      () => controller.abort(),
    );
    const error = await errorOf(runGeneration({ ...base, client, signal: controller.signal }));
    expect(error).toMatchObject({ kind: 'network', message: 'Annulé' });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('passes the signal to the request: aborting the in-flight call → Annulé', async () => {
    const controller = new AbortController();
    const create = vi.fn(
      (_params: Params, options?: { signal?: AbortSignal }) =>
        new Promise<BetaMessage>((_resolve, reject) => {
          options?.signal?.addEventListener('abort', () => reject(new Error('Request was aborted.')));
        }),
    );
    const client: MessagesClient = { beta: { messages: { create } } };
    const promise = runGeneration({ ...base, client, signal: controller.signal });
    await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create.mock.calls[0][1]).toEqual({ signal: controller.signal });
    controller.abort();
    const error = await errorOf(promise);
    expect(error).toMatchObject({ kind: 'network', message: 'Annulé' });
  });

  it('no valid submit after 8 tool calls → invalidResponse', async () => {
    const bad = () => toolUse('submit_patch', draft({ cv: { lang: 'fr', headlineVariantId: 'nope', sections: [] } }));
    const { client, create } = fakeClient(Array.from({ length: 10 }, () => bad));
    const error = await errorOf(runGeneration({ ...base, client }));
    expect(error.kind).toBe('invalidResponse');
    expect(error.message).toBe('Génération interrompue : aucun patch valide soumis');
    expect(create).toHaveBeenCalledTimes(8);
  });

  it('end_turn without submit → invalidResponse', async () => {
    const { client } = fakeClient([() => endTurn()]);
    const error = await errorOf(runGeneration({ ...base, client }));
    expect(error).toMatchObject({ kind: 'invalidResponse', message: 'Génération interrompue : aucun patch valide soumis' });
  });

  it('offer without lang → the CV is in French whatever the draft says', async () => {
    const { lang: _lang, ...offerNoLang } = offer;
    const { client } = fakeClient([() => toolUse('submit_patch', draft({ cv: { ...draft().cv, lang: 'en' } }))]);
    const patch = await runGeneration({ ...base, offer: offerNoLang, offers: [offerNoLang], client });
    expect(patch.cvs[0].lang).toBe('fr');
  });

  it('drops the new variants the CV does not reference', async () => {
    const extraHeadline = { id: 'new-h2', content: draft().headlineVariants[0].content };
    const extraVariant = { entryId: 'exp-0', variant: { id: 'new-2', content: draft().entryVariants[0].variant.content } };
    const noId = { entryId: 'skill-0', variant: { content: { fr: { label: 'React' }, en: { label: 'React' } } } };
    const { client } = fakeClient([
      () =>
        toolUse(
          'submit_patch',
          draft({
            headlineVariants: [...draft().headlineVariants, extraHeadline],
            entryVariants: [...draft().entryVariants, extraVariant, noId],
          }),
        ),
    ]);
    const patch = await runGeneration({ ...base, client });
    const [cv] = patch.cvs;
    expect(patch.headlineVariants.map((v) => v.id)).toEqual([cv.headlineVariantId]);
    expect(patch.entryVariants.map((e) => `${e.entryId}/${e.variant.id}`)).toEqual([`exp-0/${cv.sections[0].items[0].variantId}`]);
    expect(validatePatch(patch, { library, cvs: [existingCv], offers: [offer] }).errors).toEqual([]);
  });

  it('a temporary id used twice on the same entry → error returned to the model', async () => {
    const twice = draft({ entryVariants: [draft().entryVariants[0], draft().entryVariants[0]] });
    const { client, calls } = fakeClient([
      () => toolUse('score_patch', twice),
      () => toolUse('submit_patch', twice),
      () => toolUse('submit_patch', draft()),
    ]);
    await runGeneration({ ...base, client });
    expect(JSON.parse(resultsOf(calls, 1)[0].content)).toMatchObject({
      errors: ['Identifiant temporaire en double : new-1 (entrée exp-0)'],
      score: null,
    });
    const [submitted] = resultsOf(calls, 2);
    expect(submitted.is_error).toBe(true);
    expect(submitted.content).toContain('Identifiant temporaire en double : new-1 (entrée exp-0)');
  });

  it('a created variant without FR and EN text, or with different FR/EN fields → refused per variant', async () => {
    const [headline] = draft().headlineVariants;
    const [{ variant }] = draft().entryVariants;
    const bad = draft({
      headlineVariants: [{ ...headline, content: { fr: headline.content.fr, en: { title: '', introduction: '' } } }],
      entryVariants: [{ entryId: 'exp-0', variant: { ...variant, content: { fr: variant.content.fr, en: { title: 'React Developer' } } } }],
    });
    const { client, calls } = fakeClient([() => toolUse('submit_patch', bad), () => toolUse('submit_patch', draft())]);
    await runGeneration({ ...base, client });
    const [result] = resultsOf(calls, 1);
    expect(result.is_error).toBe(true);
    expect(result.content).toContain('Variante new-h (accroche) : texte FR et EN requis');
    expect(result.content).toContain('Variante new-1 (exp-0) : texte FR et EN requis');
  });

  it('draft input that does not match the schema → is_error', async () => {
    const { client, calls } = fakeClient([() => toolUse('submit_patch', { note: 1 }), () => toolUse('submit_patch', draft())]);
    await runGeneration({ ...base, client });
    expect(resultsOf(calls, 1)[0].is_error).toBe(true);
  });
});
