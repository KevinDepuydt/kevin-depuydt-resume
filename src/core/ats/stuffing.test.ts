import { readFileSync } from 'node:fs';
import { findStuffing } from 'core/ats/stuffing';
import { countTerm, skillItemCount } from 'core/ats/text';
import type { AtsCriterion, EntryKind } from 'core/model';
import { parse } from 'core/exchange';
import { resolveCv } from 'core/resolve';
import type { ResolvedCv } from 'core/resolve';

const criterion = (label: string): AtsCriterion => ({
  id: label, label, synonyms: [], category: 'hardSkill', importance: 'required',
});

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

describe('countTerm', () => {
  it('counts word-bounded occurrences, "React.js" included because "." is not a word character', () => {
    expect(countTerm('React, react et React.js', 'React')).toBe(3);
  });
  it('does not count partial words', () => {
    expect(countTerm('Reactive React', 'React')).toBe(1);
  });
});

describe('skillItemCount', () => {
  it('splits on separators and ignores the prefix before a colon', () => {
    const resolved = cv([{ kind: 'skill', text: { label: 'Front-end : React, Vue; Svelte / Solid\nQwik' } }]);
    expect(skillItemCount(resolved)).toBe(5);
  });
});

describe('findStuffing', () => {
  it('flags a term repeated more than 3 times in prose', () => {
    const resolved = cv([{ kind: 'experience', text: { details: ['React', 'React', 'React', 'React'] } }]);
    expect(findStuffing(resolved, [criterion('React')])).toMatchObject({ terms: ['React'], triggered: true });
  });

  it('does not flag 3 occurrences', () => {
    const resolved = cv([{ kind: 'experience', text: { details: ['React', 'React', 'React'] } }]);
    expect(findStuffing(resolved, [criterion('React')]).triggered).toBe(false);
  });

  it('ignores technologies lines and skills', () => {
    const resolved = cv(
      [
        { kind: 'experience', text: { description: ['Built with React'], technologies: 'React React React React React' } },
        { kind: 'skill', text: { label: 'React, React, React, React, React' } },
      ],
      '',
    );
    expect(findStuffing(resolved, [criterion('React')]).triggered).toBe(false);
  });

  it('flags more than 50 skill items', () => {
    const label = Array.from({ length: 51 }, (_, i) => `skill${i}`).join(', ');
    const result = findStuffing(cv([{ kind: 'skill', text: { label } }]), []);
    expect(result).toMatchObject({ skillItems: 51, triggered: true, terms: [] });
  });

  it('does not flag the seed CV', async () => {
    const { library, cvs } = await parse(readFileSync('src/data/seed.json', 'utf8'));
    const resolved = resolveCv(cvs[0], library, { years: 10 });
    const criteria = ['React', 'TypeScript', 'JavaScript'].map(criterion);
    expect(findStuffing(resolved, criteria).triggered).toBe(false);
  });
});
