import { cvToSections, findCriterion, matchesTerm, normalize } from 'core/ats/text';
import type { AtsCriterion, EntryKind } from 'core/model';
import type { ResolvedCv } from 'core/resolve';

describe('normalize', () => {
  it('lowercases, strips accents and compacts whitespace', () => {
    expect(normalize('  Développeur   FRONT\n end ')).toBe('developpeur front end');
  });
});

describe('matchesTerm', () => {
  it.each([
    ['Expert React & TypeScript', 'react', true],
    ['JavaScript', 'Java', false],
    ['C++ et C#', 'C++', true],
    ['C++ et C#', 'C', false],
    ['Node.js, Nest', 'node.js', true],
    ['ASP.NET Core', '.NET', true],
    ['Développeur front', 'developpeur', true],
    ['anything', '', false],
    ['xjava java', 'java', true],
  ])('(%j, %j) -> %s', (haystack, term, expected) => {
    expect(matchesTerm(haystack, term)).toBe(expected);
  });
});

const item = (entryId: string, label: string) => ({
  entryId,
  variantId: 'v',
  facts: {},
  text: { label, tags: ['a', 'b'] },
});

const cv = (template: ResolvedCv['template'], kinds: EntryKind[]): ResolvedCv => ({
  lang: 'fr',
  theme: 'default',
  template,
  showPhoto: false,
  name: 'N',
  contact: { email: '', phone: '', linkedin: '', github: '' },
  headline: { title: 'Titre', introduction: 'Intro' },
  sections: kinds.map((kind) => ({ kind, items: [item(`${kind}-1`, kind)] })),
  warnings: [],
});

describe('cvToSections', () => {
  const kinds: EntryKind[] = ['experience', 'skill', 'education', 'hobby', 'softSkill', 'language', 'reference'];

  it('puts the headline first, then left then right columns for two-columns', () => {
    const sections = cvToSections(cv('two-columns', kinds));
    expect(sections[0]).toEqual({ zone: 'headline', text: 'Titre\nIntro' });
    expect(sections.slice(1).map((s) => s.kind)).toEqual([
      'skill', 'hobby', 'softSkill', 'language', 'experience', 'education', 'reference',
    ]);
  });

  it('keeps CV section order for one-column', () => {
    const sections = cvToSections(cv('one-column', kinds));
    expect(sections.slice(1).map((s) => s.kind)).toEqual(kinds);
  });

  it('maps zones, entry ids and joins array values and facts', () => {
    const resolved = cv('one-column', ['experience', 'language', 'hobby']);
    resolved.sections[0].items[0].facts = { company: 'Acme' };
    const sections = cvToSections(resolved);
    expect(sections.slice(1).map((s) => s.zone)).toEqual(['experience', 'skills', 'other']);
    expect(sections[1].entryId).toBe('experience-1');
    expect(sections[1].text).toBe('experience\na\nb\nAcme');
  });
});

describe('findCriterion', () => {
  const criterion: AtsCriterion = {
    id: 'c', label: 'React', synonyms: ['ReactJS'], category: 'hardSkill', importance: 'required',
  };

  it('returns distinct zones in first-seen order, matching label or synonyms', () => {
    const zones = findCriterion(
      [
        { zone: 'headline', text: 'Dev ReactJS' },
        { zone: 'experience', text: 'react' },
        { zone: 'experience', text: 'react again' },
        { zone: 'skills', text: 'vue' },
      ],
      criterion,
    );
    expect(zones).toEqual(['headline', 'experience']);
  });
});
