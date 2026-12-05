import { computeHints } from 'core/ats/hints';
import type { AtsCriterion, EntryKind } from 'core/model';
import type { ResolvedCv } from 'core/resolve';

const cv = (sections: { kind: EntryKind; text: Record<string, string | string[]> }[], introduction = ''): ResolvedCv => ({
  lang: 'fr',
  theme: 'default',
  template: 'one-column',
  showPhoto: false,
  name: 'N',
  contact: { email: '', phone: '', linkedin: '', github: '' },
  headline: { title: 'Dev', introduction },
  sections: sections.map((s, i) => ({ kind: s.kind, items: [{ entryId: `e${i}`, variantId: 'v', facts: {}, text: s.text }] })),
  warnings: [],
});

const ci: AtsCriterion = { id: 'ci', label: 'CI/CD', synonyms: ['intégration continue'], category: 'hardSkill', importance: 'required' };

describe('computeHints', () => {
  it('counts printed experience bullets containing a number', () => {
    const resolved = cv([
      { kind: 'experience', text: { details: ['Réduit le temps de build de 40 %', 'Migré 12 applications', 'Animé des revues de code'] } },
    ]);
    expect(computeHints(resolved, []).quantified).toEqual({ withNumber: 2, total: 3 });
  });

  it('counts a printed description as one bullet and ignores hidden details', () => {
    const resolved = cv([
      { kind: 'experience', text: { description: 'Gain de 3 points', details: ['caché 1', 'caché 2'] } },
    ]);
    expect(computeHints(resolved, []).quantified).toEqual({ withNumber: 1, total: 1 });
  });

  it('reports the missing form when only the acronym is in the CV', () => {
    const resolved = cv([{ kind: 'skill', text: { label: 'CI/CD, Docker' } }]);
    expect(computeHints(resolved, [ci]).acronyms).toEqual([{ criterionId: 'ci', missing: 'intégration continue' }]);
  });

  it('reports the acronym when only the long form is in the CV', () => {
    const resolved = cv([{ kind: 'skill', text: { label: 'Intégration continue' } }]);
    expect(computeHints(resolved, [ci]).acronyms).toEqual([{ criterionId: 'ci', missing: 'CI/CD' }]);
  });

  it('reports nothing when both or neither form is present', () => {
    expect(computeHints(cv([{ kind: 'skill', text: { label: 'CI/CD, intégration continue' } }]), [ci]).acronyms).toEqual([]);
    expect(computeHints(cv([{ kind: 'skill', text: { label: 'Docker' } }]), [ci]).acronyms).toEqual([]);
  });
});
