import { resolveCv } from 'core/resolve';
import type { Cv, Entry, Library } from 'core/model';

const exp = (id: string, fr: string, en: string): Entry => ({
  id,
  kind: 'experience',
  facts: { company: `Co-${id}` },
  variants: [
    { id: `${id}-v1`, name: 'v1', content: { fr: { description: `${fr}-1` }, en: { description: `${en}-1` } } },
    { id: `${id}-v2`, name: 'v2', content: { fr: { description: `${fr}-2`, details: ['d {{years}}'] }, en: { description: `${en}-2`, details: [] } } },
  ],
});

const library: Library = {
  profile: {
    name: 'Kevin',
    contact: { email: 'e', phone: 'p', linkedin: 'l', github: 'g' },
    headlines: [
      { id: 'h1', name: 'h1', content: { fr: { title: 'Dev', introduction: 'Depuis {{years}} ans' }, en: { title: 'Dev EN', introduction: 'For {{years}} years' } } },
    ],
  },
  entries: [
    exp('a', 'A-fr', 'A-en'),
    exp('b', 'B-fr', 'B-en'),
    { id: 's', kind: 'skill', facts: {}, variants: [{ id: 's1', name: 's', content: { fr: { label: 'React' }, en: { label: 'React' } } }] },
  ],
};

const baseCv: Cv = {
  id: 'cv', name: 'cv', lang: 'fr', theme: 'default', template: 'two-columns', showPhoto: true,
  headlineVariantId: 'h1', updatedAt: '', sections: [
    { kind: 'experience', items: [{ entryId: 'b', variantId: 'b-v2' }, { entryId: 'a', variantId: 'a-v1' }] },
    { kind: 'skill', items: [{ entryId: 's', variantId: 's1' }] },
  ],
};

describe('resolveCv', () => {
  it('resolves selected items in cv order with chosen variant in cv.lang', () => {
    const r = resolveCv(baseCv, library, { years: 8 });
    expect(r.sections.map((s) => s.kind)).toEqual(['experience', 'skill']);
    expect(r.sections[0].items.map((i) => i.entryId)).toEqual(['b', 'a']);
    expect(r.sections[0].items[0].text.description).toBe('B-fr-2');
    expect(r.sections[0].items[1].text.description).toBe('A-fr-1');
    expect(r.sections[0].items[0].facts).toEqual({ company: 'Co-b' });
    expect(r.name).toBe('Kevin');
  });

  it('resolves the language of the CV', () => {
    const r = resolveCv({ ...baseCv, lang: 'en' }, library, { years: 8 });
    expect(r.sections[0].items[0].text.description).toBe('B-en-2');
    expect(r.headline.title).toBe('Dev EN');
  });

  it('interpolates vars in all text fields', () => {
    const r = resolveCv(baseCv, library, { years: 8 });
    expect(r.headline.introduction).toBe('Depuis 8 ans');
    expect(r.sections[0].items[0].text.details).toEqual(['d 8']);
  });

  it('falls back to the other language when a field is empty', () => {
    const lib: Library = structuredClone(library);
    lib.entries[0].variants[0].content.fr.description = '';
    const r = resolveCv(baseCv, lib, {});
    const item = r.sections[0].items[1];
    expect(item.text.description).toBe('A-en-1');
    expect(r.warnings).toContain('experience:a:a-v1:description manquant en fr');
  });

  it('falls back for empty headline fields with a warning', () => {
    const lib: Library = structuredClone(library);
    lib.profile.headlines[0].content.fr.title = '';
    const r = resolveCv(baseCv, lib, {});
    expect(r.headline.title).toBe('Dev EN');
    expect(r.warnings).toContain('headline:h1:title manquant en fr');
  });

  it('skips items whose entry no longer exists', () => {
    const cv: Cv = { ...baseCv, sections: [{ kind: 'experience', items: [{ entryId: 'gone', variantId: 'x' }, { entryId: 'a', variantId: 'a-v1' }] }] };
    const r = resolveCv(cv, library, {});
    expect(r.sections[0].items.map((i) => i.entryId)).toEqual(['a']);
  });

  it('uses first variant when variantId is unknown', () => {
    const cv: Cv = { ...baseCv, sections: [{ kind: 'experience', items: [{ entryId: 'a', variantId: 'nope' }] }] };
    const r = resolveCv(cv, library, {});
    expect(r.sections[0].items[0].variantId).toBe('a-v1');
    expect(r.sections[0].items[0].text.description).toBe('A-fr-1');
  });
});
