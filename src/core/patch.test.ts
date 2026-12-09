import { describe, expect, it } from 'vitest';
import type { Cv, JobOffer, Library, Variant } from 'core/model';
import { ExchangeError } from 'core/exchange';
import { applyPatch, parsePatch, patchFileName, validatePatch, variantHash, type CvPatch } from 'core/patch';

const variant = (id: string, title = 't'): Variant => ({
  id,
  name: id,
  content: { fr: { title }, en: { title } },
});

const library: Library = {
  profile: {
    name: 'N',
    contact: { email: 'e', phone: 'p', linkedin: 'l', github: 'g' },
    headlines: [variant('h1')],
  },
  entries: [
    { id: 'exp1', kind: 'experience', facts: {}, variants: [variant('v1')] },
    { id: 'edu1', kind: 'education', facts: {}, variants: [variant('v1')] },
  ],
};

const baseCv: Cv = {
  id: 'cv1',
  name: 'CV',
  lang: 'fr',
  theme: 'default',
  template: 'modern',
  showPhoto: false,
  headlineVariantId: 'h1',
  sections: [{ kind: 'experience', items: [{ entryId: 'exp1', variantId: 'v1' }] }],
  updatedAt: '2026-01-01',
};

const offers: JobOffer[] = [{ id: 'o1', title: 'Offer', rawText: 'x' }];
const state = { library, cvs: [baseCv], offers };

const makePatch = (over: Partial<CvPatch> = {}): CvPatch => ({
  kind: 'cv-factory-patch',
  schemaVersion: 1,
  createdAt: '2026-01-02',
  offerId: 'o1',
  note: '',
  base: { exportedAt: '2026-01-01', variantHashes: {} },
  headlineVariants: [variant('ats-h1')],
  entryVariants: [{ entryId: 'exp1', variant: variant('ats-v1') }],
  cvs: [
    {
      ...baseCv,
      id: 'ats-cv1',
      offerId: 'o1',
      headlineVariantId: 'ats-h1',
      sections: [{ kind: 'experience', items: [{ entryId: 'exp1', variantId: 'ats-v1' }] }],
    },
  ],
  ...over,
});

describe('variantHash', () => {
  it('is stable regardless of key order', () => {
    const a = variant('a');
    const b: Variant = {
      id: 'a',
      name: 'a',
      content: { en: { title: 't' }, fr: { title: 't' } },
    };
    expect(variantHash(a)).toBe(variantHash(b));
    expect(variantHash(a)).toMatch(/^[0-9a-f]{8}$/);
    expect(variantHash(variant('a', 'other'))).not.toBe(variantHash(a));
  });
});

describe('parsePatch', () => {
  it('parses a valid patch', () => {
    expect(parsePatch(JSON.stringify(makePatch())).offerId).toBe('o1');
  });
  it('throws ExchangeError on invalid JSON and bad shape', () => {
    expect(() => parsePatch('{')).toThrow(ExchangeError);
    expect(() => parsePatch(JSON.stringify({ kind: 'cv-factory-patch' }))).toThrow(/invalide/);
  });
});

describe('validatePatch', () => {
  it('accepts a valid patch', () => {
    expect(validatePatch(makePatch(), state)).toEqual({ errors: [], staleVariants: [] });
  });
  it('rejects ids without ats- prefix', () => {
    const p = makePatch({
      headlineVariants: [variant('bad-h')],
      entryVariants: [{ entryId: 'exp1', variant: variant('bad-v') }],
      cvs: [{ ...makePatch().cvs[0], id: 'bad-cv' }],
    });
    const { errors } = validatePatch(p, state);
    for (const id of ['bad-h', 'bad-v', 'bad-cv']) expect(errors.join('\n')).toContain(id);
  });
  it('rejects ids that already exist', () => {
    const lib = {
      ...library,
      entries: [{ ...library.entries[0], variants: [variant('v1'), variant('ats-v1')] }],
      profile: { ...library.profile, headlines: [variant('h1'), variant('ats-h1')] },
    };
    const { errors } = validatePatch(makePatch(), {
      library: lib,
      cvs: [{ ...baseCv, id: 'ats-cv1' }],
      offers,
    });
    for (const id of ['ats-h1', 'ats-v1', 'ats-cv1']) expect(errors.join('\n')).toContain(id);
  });
  it('rejects unknown entryId', () => {
    const p = makePatch({ entryVariants: [{ entryId: 'nope', variant: variant('ats-v1') }] });
    expect(validatePatch(p, state).errors.join('\n')).toContain('nope');
  });
  it('rejects kinds outside experience/skill/softSkill', () => {
    const p = makePatch({ entryVariants: [{ entryId: 'edu1', variant: variant('ats-v1') }] });
    expect(validatePatch(p, state).errors.join('\n')).toContain('edu1');
  });
  it('rejects unknown offerId', () => {
    const p = makePatch({ offerId: 'zzz' });
    expect(validatePatch(p, state).errors.join('\n')).toContain('zzz');
  });
  it('rejects cv whose offerId differs from the patch', () => {
    const p = makePatch();
    p.cvs[0] = { ...p.cvs[0], offerId: 'other' };
    expect(validatePatch(p, state).errors.join('\n')).toContain('ats-cv1');
  });
  it('rejects a cv section whose kind differs from the entry kind', () => {
    const p = makePatch();
    p.cvs[0] = { ...p.cvs[0], sections: [{ kind: 'skill', items: [{ entryId: 'exp1', variantId: 'v1' }] }] };
    expect(validatePatch(p, state).errors.join('\n')).toContain('exp1');
  });
  it('rejects dangling references in cvs', () => {
    const p = makePatch();
    p.cvs[0] = {
      ...p.cvs[0],
      headlineVariantId: 'ghost-h',
      sections: [
        {
          kind: 'experience',
          items: [
            { entryId: 'exp1', variantId: 'ghost-v' },
            { entryId: 'ghost-e', variantId: 'v1' },
          ],
        },
      ],
    };
    const msg = validatePatch(p, state).errors.join('\n');
    for (const id of ['ghost-h', 'ghost-v', 'ghost-e']) expect(msg).toContain(id);
  });
  it('rejects duplicate ids inside the patch', () => {
    const p = makePatch({ headlineVariants: [variant('ats-h1'), variant('ats-h1')] });
    expect(validatePatch(p, state).errors.join('\n')).toContain('ats-h1');
  });
  it('detects stale variants', () => {
    const p = makePatch({
      base: {
        exportedAt: 'x',
        variantHashes: {
          'exp1/v1': variantHash(variant('v1', 'old')),
          'headline/h1': variantHash(variant('h1')),
        },
      },
    });
    expect(validatePatch(p, state).staleVariants).toEqual(['exp1/v1']);
  });
});

describe('applyPatch', () => {
  it('adds variants and cvs without touching existing ones nor the input', () => {
    const snapshot = JSON.stringify({ library, cvs: [baseCv] });
    const out = applyPatch({ library, cvs: [baseCv] }, makePatch());
    expect(JSON.stringify({ library, cvs: [baseCv] })).toBe(snapshot);
    expect(out.library.entries[0].variants.map((v) => v.id)).toEqual(['v1', 'ats-v1']);
    expect(out.library.entries[0].variants[0]).toEqual(library.entries[0].variants[0]);
    expect(out.library.entries[1]).toEqual(library.entries[1]);
    expect(out.library.profile.headlines.map((v) => v.id)).toEqual(['h1', 'ats-h1']);
    expect(out.cvs.map((c) => c.id)).toEqual(['cv1', 'ats-cv1']);
  });
});

describe('patchFileName', () => {
  it('joins the day and the slug of the cleaned offer title', () => {
    expect(patchFileName('Développeur·se Front-End React (H/F) - CDI, Lyon', '2026-12-09')).toBe(
      '2026-12-09-developpeur-se-front-end-react.json',
    );
    expect(patchFileName('Dev React', '2026-12-09')).toBe('2026-12-09-dev-react.json');
  });

  it('falls back to « offre » when the title has no word', () => {
    expect(patchFileName(' (H/F) ', '2026-12-09')).toBe('2026-12-09-offre.json');
  });
});
