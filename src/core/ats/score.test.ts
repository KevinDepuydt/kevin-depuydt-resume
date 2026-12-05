import { scoreCv } from 'core/ats/score';
import type { AtsCriterion, Cv, Entry, JobOffer, Library } from 'core/model';

const variant = (id: string, fr: Record<string, string | string[]>) => ({
  id,
  name: id,
  content: { fr, en: {} },
});

const entries: Entry[] = [
  { id: 'exp1', kind: 'experience', facts: {}, variants: [
    variant('v1', { role: 'Dev', description: ['Built apps with React'] }),
    variant('v2', { role: 'Dev', description: ['Built GraphQL APIs'] }),
  ] },
  { id: 'exp2', kind: 'experience', facts: {}, variants: [variant('v1', { role: 'Dev', description: ['GraphQL gateway'] })] },
  { id: 'sk1', kind: 'skill', facts: {}, variants: [variant('v1', { label: 'Azure' })] },
];

const library = (email = 'a@b.c', phone = '123'): Library => ({
  profile: {
    name: 'N',
    contact: { email, phone, linkedin: '', github: '' },
    headlines: [variant('h', { title: 'Developer', introduction: 'Hello' })],
  },
  entries,
});

const cv = (overrides: Partial<Cv> = {}): Cv => ({
  id: 'cv',
  name: 'cv',
  lang: 'fr',
  theme: 'default',
  template: 'one-column',
  showPhoto: false,
  headlineVariantId: 'h',
  sections: [
    { kind: 'experience', items: [{ entryId: 'exp1', variantId: 'v1' }] },
    { kind: 'skill', items: [{ entryId: 'sk1', variantId: 'v1' }] },
  ],
  updatedAt: '',
  ...overrides,
});

const crit = (id: string, label: string, importance: AtsCriterion['importance']): AtsCriterion => ({
  id,
  label,
  synonyms: [],
  category: 'hardSkill',
  importance,
});

const offer = (criteria: AtsCriterion[], lang?: JobOffer['lang']): JobOffer => ({
  id: 'o',
  title: 'Developer',
  rawText: '',
  criteria,
  lang,
});

const mixed = [crit('react', 'React', 'required'), crit('azure', 'Azure', 'required'), crit('gql', 'GraphQL', 'preferred')];

describe('scoreCv', () => {
  it('all required found in experience -> keywordScore 100', () => {
    const report = scoreCv({ cv: cv(), library: library(), offer: offer([crit('react', 'React', 'required')]), vars: {} });
    expect(report.keywordScore).toBe(100);
    expect(report.score).toBe(100);
  });

  it('mixed', () => {
    const report = scoreCv({ cv: cv(), library: library(), offer: offer(mixed), vars: {} });
    expect(report.results.map((r) => r.credit)).toEqual([1, 0.6, 0]);
    expect(report.keywordScore).toBe(69);
    expect(report.score).toBe(69);
    expect(report.issues).toEqual([]);
  });

  it('penalties stack', () => {
    const report = scoreCv({ cv: cv({ template: 'two-columns' }), library: library(), offer: offer(mixed, 'en'), vars: {} });
    expect(report.issues.map((i) => i.code)).toEqual(['twoColumns', 'langMismatch']);
    expect(report.score).toBe(69 - 10 - 15);
  });

  it('flags missing contact and overflow, clamps at 0', () => {
    const report = scoreCv({
      cv: cv(),
      library: library(' ', '123'),
      offer: offer([crit('gql', 'GraphQL', 'required')]),
      vars: {},
      overflowsOnePage: true,
    });
    expect(report.issues.map((i) => i.code)).toEqual(['missingContact', 'requiredMissing', 'overflow']);
    expect(report.score).toBe(0);
  });

  it('no criteria -> keywordScore 0 and no results', () => {
    const report = scoreCv({ cv: cv(), library: library(), offer: offer([]), vars: {} });
    expect(report.keywordScore).toBe(0);
    expect(report.results).toEqual([]);
  });

  it('repetition does not add', () => {
    const lib = library();
    lib.entries = [
      { id: 'e', kind: 'experience', facts: {}, variants: [variant('v', { d: 'React React React React React' })] },
    ];
    const c = cv({ sections: [{ kind: 'experience', items: [{ entryId: 'e', variantId: 'v' }] }] });
    const report = scoreCv({ cv: c, library: lib, offer: offer([crit('react', 'React', 'required')]), vars: {} });
    expect(report.results[0].credit).toBe(1);
  });

  it('deterministic', () => {
    const input = { cv: cv(), library: library(), offer: offer(mixed), vars: {} };
    expect(scoreCv(input)).toEqual(scoreCv(input));
  });

  it('suggests unselected variant containing missing criterion', () => {
    const report = scoreCv({ cv: cv(), library: library(), offer: offer(mixed), vars: {} });
    expect(report.suggestions).toEqual([
      { criterionId: 'gql', entryId: 'exp1', variantId: 'v2', alreadySelected: true },
      { criterionId: 'gql', entryId: 'exp2', variantId: 'v1', alreadySelected: false },
    ]);
  });

  it('does not score text that the template hides (details when a description is set)', () => {
    const lib = library();
    lib.entries = [
      {
        id: 'e',
        kind: 'experience',
        facts: {},
        variants: [variant('v', { title: 'Dev', description: 'Built apps', context: 'Kubernetes', details: ['Kubernetes'] })],
      },
    ];
    const c = cv({ sections: [{ kind: 'experience', items: [{ entryId: 'e', variantId: 'v' }] }] });
    const report = scoreCv({ cv: c, library: lib, offer: offer([crit('k8s', 'Kubernetes', 'required')]), vars: {} });
    expect(report.results[0].credit).toBe(0);
  });

  it('does not suggest a variant whose match is only in hidden text', () => {
    const lib = library();
    lib.entries = [
      {
        id: 'e',
        kind: 'experience',
        facts: {},
        variants: [
          variant('v1', { title: 'Dev', description: 'Built apps' }),
          variant('v2', { title: 'Dev', description: 'Built tools', details: ['Kubernetes'] }),
          variant('v3', { title: 'Dev', details: ['Kubernetes'] }),
        ],
      },
    ];
    const c = cv({ sections: [{ kind: 'experience', items: [{ entryId: 'e', variantId: 'v1' }] }] });
    const report = scoreCv({ cv: c, library: lib, offer: offer([crit('k8s', 'Kubernetes', 'required')]), vars: {} });
    expect(report.suggestions.map((s) => s.variantId)).toEqual(['v3']);
  });

  it('gives weak credit to a non-title criterion found only in the headline', () => {
    const c = cv({ sections: [] });
    const report = scoreCv({ cv: c, library: library(), offer: offer([crit('dev', 'Developer', 'required')]), vars: {} });
    expect(report.results[0].zones).toEqual(['headline']);
    expect(report.results[0].credit).toBe(0.6);
  });

  it('gives strong credit to a title criterion found only in the headline', () => {
    const c = cv({ sections: [] });
    const title: AtsCriterion = { ...crit('dev', 'Developer', 'required'), category: 'title' };
    const report = scoreCv({ cv: c, library: library(), offer: offer([title]), vars: {} });
    expect(report.results[0].credit).toBe(1);
  });

  it('penalizes a headline that misses the offer title', () => {
    const o = { ...offer([]), title: 'Product Designer' };
    const report = scoreCv({ cv: cv(), library: library(), offer: o, vars: {} });
    expect(report.issues).toEqual([{ code: 'titleMismatch', penalty: 5 }]);
  });

  it('suggests a headline variant covering the title', () => {
    const lib = library();
    lib.profile.headlines.push(variant('h2', { title: 'Product Designer' }));
    const o = { ...offer([]), title: 'Product Designer' };
    const report = scoreCv({ cv: cv(), library: lib, offer: o, vars: {} });
    expect(report.headlineSuggestions).toEqual(['h2']);
  });

  describe('recency', () => {
    const now = new Date(2026, 11, 5);
    const dated = (id: string, date: string): Entry => ({
      id,
      kind: 'experience',
      facts: {},
      variants: [variant('v', { date, description: 'Built apps with React' })],
    });
    const run = (entries: Entry[]) => {
      const lib = library();
      lib.entries = entries;
      const c = cv({
        sections: [{ kind: 'experience', items: entries.map((e) => ({ entryId: e.id, variantId: 'v' })) }],
      });
      return scoreCv({ cv: c, library: lib, offer: offer([crit('react', 'React', 'required')]), vars: {}, now });
    };

    it('gives 0.8 credit to a criterion only found in an old experience', () => {
      expect(run([dated('old', '2012 - 2016')]).results[0].credit).toBe(0.8);
    });

    it('full credit when one matching experience is recent', () => {
      expect(run([dated('old', '2012 - 2016'), dated('new', '2024 - Today')]).results[0].credit).toBe(1);
    });
  });
});

describe('scoreCv required cap and stuffing', () => {
  const vars = { years: 10 };
  const now = new Date('2026-12-01');

  it('caps the score at 75 when a required criterion is missing', () => {
    const criteria = [
      crit('react', 'React', 'required'),
      crit('apps', 'apps', 'required'),
      crit('built', 'Built', 'required'),
      crit('k8s', 'Kubernetes', 'required'),
      crit('with', 'with', 'preferred'),
      crit('dev', 'Dev', 'preferred'),
    ];
    const report = scoreCv({ cv: cv(), library: library(), offer: offer(criteria), vars, now });
    expect(report.keywordScore).toBeGreaterThan(75);
    expect(report.score).toBe(75);
    expect(report.capped).toBe(true);
    expect(report.issues).toContainEqual({ code: 'requiredMissing', penalty: 0, details: ['Kubernetes'] });
  });

  it('does not cap when no required criterion is missing', () => {
    const report = scoreCv({ cv: cv(), library: library(), offer: offer([crit('react', 'React', 'required')]), vars, now });
    expect(report.capped).toBe(false);
    expect(report.score).toBe(100);
  });

  it('stuffing issue lowers the score by 5', () => {
    const lib: Library = {
      ...library(),
      entries: [
        { id: 'exp1', kind: 'experience', facts: {}, variants: [variant('v1', { role: 'Dev', details: ['React', 'React', 'React', 'React'] })] },
      ],
    };
    const report = scoreCv({ cv: cv(), library: lib, offer: offer([crit('react', 'React', 'required')]), vars, now });
    expect(report.issues).toContainEqual({ code: 'keywordStuffing', penalty: 5, details: ['React'] });
    expect(report.score).toBe(95);
  });
});
