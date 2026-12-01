import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';
import { extractCriteria, ExtractionError, type MessagesClient } from 'core/ats/extract';

type BetaMessage = Anthropic.Beta.BetaMessage;

function message(stopReason: string, text: string): BetaMessage {
  return {
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    stop_reason: stopReason,
    content: [{ type: 'text', text }],
  } as unknown as BetaMessage;
}

function fakeClient(impl: () => Promise<BetaMessage>) {
  const create = vi.fn((_params: Anthropic.Beta.MessageCreateParamsNonStreaming) => impl());
  const client: MessagesClient = { beta: { messages: { create } } };
  return { client, create };
}

const opts = { apiKey: 'sk-test', model: 'claude-opus-5-5' };

const validOutput = {
  lang: 'fr',
  criteria: [
    { label: 'React', synonyms: ['React.js', 'ReactJS'], category: 'hardSkill', importance: 'required' },
    { label: 'Travail en équipe', synonyms: ['teamwork'], category: 'softSkill', importance: 'preferred' },
  ],
};

async function kindOf(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ExtractionError);
  return (error as ExtractionError).kind;
}

describe('extractCriteria', () => {
  it('parses structured output and assigns ids', async () => {
    const { client, create } = fakeClient(async () => message('end_turn', JSON.stringify(validOutput)));
    const result = await extractCriteria('Offre React', { ...opts, client });

    expect(result.lang).toBe('fr');
    expect(result.criteria).toHaveLength(2);
    expect(result.criteria[0]).toMatchObject(validOutput.criteria[0]);
    expect(result.criteria[0].id).toEqual(expect.any(String));
    expect(result.criteria[0].id).not.toBe(result.criteria[1].id);

    const params = create.mock.calls[0][0];
    expect(params).toMatchObject({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: [{ role: 'user', content: 'Offre React' }],
      output_config: { format: { type: 'json_schema' } },
    });
  });

  it('401 → ExtractionError auth', async () => {
    const { client } = fakeClient(async () => {
      throw new Anthropic.AuthenticationError(401, undefined, 'invalid x-api-key', new Headers());
    });
    expect(await kindOf(extractCriteria('x', { ...opts, client }))).toBe('auth');
  });

  it('connection error → network', async () => {
    const { client } = fakeClient(async () => {
      throw new Anthropic.APIConnectionError({ message: 'Connection error.' });
    });
    expect(await kindOf(extractCriteria('x', { ...opts, client }))).toBe('network');
  });

  it('other API error → network with status', async () => {
    const { client } = fakeClient(async () => {
      throw new Anthropic.InternalServerError(500, undefined, 'boom', new Headers());
    });
    const error = await extractCriteria('x', { ...opts, client }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ExtractionError);
    expect((error as ExtractionError).kind).toBe('network');
    expect((error as ExtractionError).message).toContain('500');
  });

  it('malformed JSON → invalidResponse', async () => {
    const { client } = fakeClient(async () => message('end_turn', '{ not json'));
    expect(await kindOf(extractCriteria('x', { ...opts, client }))).toBe('invalidResponse');
  });

  it('output missing criteria → invalidResponse', async () => {
    const { client } = fakeClient(async () => message('end_turn', JSON.stringify({ lang: 'fr' })));
    expect(await kindOf(extractCriteria('x', { ...opts, client }))).toBe('invalidResponse');
  });

  it('max_tokens → invalidResponse', async () => {
    const { client } = fakeClient(async () => message('max_tokens', '{"lang":"fr","crit'));
    expect(await kindOf(extractCriteria('x', { ...opts, client }))).toBe('invalidResponse');
  });

  it('refusal → refusal', async () => {
    const { client } = fakeClient(async () => message('refusal', ''));
    expect(await kindOf(extractCriteria('x', { ...opts, client }))).toBe('refusal');
  });

  it('no key → noApiKey without calling the client', async () => {
    const { client, create } = fakeClient(async () => message('end_turn', JSON.stringify(validOutput)));
    expect(await kindOf(extractCriteria('x', { ...opts, apiKey: '  ', client }))).toBe('noApiKey');
    expect(create).not.toHaveBeenCalled();
  });
});
