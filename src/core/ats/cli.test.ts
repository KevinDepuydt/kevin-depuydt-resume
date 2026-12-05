// @vitest-environment node
import { describe, expect, it } from 'vitest';
import seed from 'data/seed.json';
import { parse, serialize } from 'core/exchange';
import type { Cv, JobOffer, Library } from 'core/model';
import { cvPlainText, cvReport, listSummary, withPatch } from 'core/ats/cli';
import type { CvPatch } from 'core/patch';

type State = { library: Library; cvs: Cv[]; offers: JobOffer[] };

const offer: JobOffer = {
  id: 'offer-1',
  title: 'Développeur Front-end Senior',
  rawText: 'Nous cherchons un développeur React et TypeScript senior pour des applications web.',
  lang: 'fr',
  criteria: [
    { id: 'c1', label: 'React', synonyms: [], category: 'hardSkill', importance: 'required' },
    { id: 'c2', label: 'TypeScript', synonyms: [], category: 'hardSkill', importance: 'preferred' },
  ],
};

const load = async (offers: JobOffer[] = [offer]): Promise<State> =>
  parse(JSON.stringify({ ...seed, offers }));

const NOW = new Date('2026-12-06');

describe('listSummary', () => {
  it('lists the cv, the offers and the experiences', async () => {
    const summary = listSummary(await load());
    expect(summary.cvs.map((c) => c.id)).toContain('cv-main');
    expect(summary.offers).toEqual([{ id: 'offer-1', title: offer.title, criteria: 2 }]);
    expect(summary.experiences).toHaveLength(9);
    expect(summary.experiences[0]).toMatchObject({ id: 'exp-0', company: 'Axiome Solution', hasDossier: false });
    expect(summary.experiences[0].variants).toBeGreaterThan(0);
  });
});

describe('cvPlainText', () => {
  it('starts with the headline title', async () => {
    const state = await load();
    const text = cvPlainText(state, 'cv-main');
    const headline = state.library.profile.headlines.find((h) => h.id === state.cvs[0].headlineVariantId)!;
    const title = headline.content[state.cvs[0].lang].title as string;
    expect(text.startsWith(title)).toBe(true);
  });

  it('throws for an unknown cv', async () => {
    expect(() => cvPlainText(await_state, 'nope')).toThrow(/nope/);
  });
});

let await_state: State;
await_state = await load();

describe('cvReport', () => {
  it('adds similarity, words and lines', async () => {
    const report = cvReport(await load(), 'cv-main', 'offer-1', NOW);
    expect(report.similarity).toBeGreaterThanOrEqual(0);
    expect(report.similarity).toBeLessThanOrEqual(1);
    expect(report.words).toBeGreaterThan(0);
    expect(report.lines).toBeGreaterThan(0);
    expect(report.score).toBeGreaterThanOrEqual(0);
  });

  it('throws when the offer has no criteria', async () => {
    const state = await load([{ ...offer, criteria: undefined }]);
    expect(() => cvReport(state, 'cv-main', 'offer-1', NOW)).toThrow('Aucun critère extrait pour l\'offre offer-1');
  });

  it('throws for an unknown offer', async () => {
    expect(() => cvReport(await_state, 'cv-main', 'zzz', NOW)).toThrow(/zzz/);
  });
});

describe('withPatch', () => {
  const patchFor = (state: State, over: Partial<CvPatch> = {}): CvPatch => ({
    kind: 'cv-factory-patch',
    schemaVersion: 1,
    createdAt: '2026-12-06T00:00:00.000Z',
    offerId: 'offer-1',
    note: '',
    base: { exportedAt: '', variantHashes: {} },
    headlineVariants: [],
    entryVariants: [],
    cvs: [{ ...state.cvs[0], id: 'ats-cv', name: 'Patched', offerId: 'offer-1' }],
    ...over,
  });

  it('merges the patch cvs and keeps offers', async () => {
    const state = await load();
    const merged = withPatch(state, patchFor(state));
    expect(merged.cvs.map((c) => c.id)).toContain('ats-cv');
    expect(merged.offers).toEqual(state.offers);
  });

  it('throws the joined errors when the patch is invalid', async () => {
    const state = await load();
    expect(() => withPatch(state, patchFor(state, { offerId: 'missing' }))).toThrow(/missing/);
  });
});

describe('parse under node', () => {
  it('reads an export with a photo data URL', async () => {
    const state = await load();
    const json = await serialize({
      ...state,
      library: { ...state.library, profile: { ...state.library.profile, photo: new Blob(['x'], { type: 'image/jpeg' }) } },
    });
    await expect(parse(json)).resolves.toBeDefined();
  });
});
