import { describe, expect, it } from 'vitest';
import type { Cv } from 'core/model';
import { moveItem, moveSection, setVariant, toggleItem } from 'pages/compose/compose';

function buildCv(): Cv {
  return {
    id: 'cv',
    name: 'CV',
    lang: 'fr',
    theme: 'default',
    template: 'two-columns',
    showPhoto: true,
    headlineVariantId: 'h',
    sections: [
      {
        kind: 'experience',
        items: [
          { entryId: 'e1', variantId: 'v1' },
          { entryId: 'e2', variantId: 'v2' },
          { entryId: 'e3', variantId: 'v3' },
        ],
      },
      { kind: 'skill', items: [{ entryId: 's1', variantId: 'sv1' }] },
      { kind: 'language', items: [] },
    ],
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

const ids = (cv: Cv, kind: string) => cv.sections.find((s) => s.kind === kind)?.items.map((i) => i.entryId);

describe('toggleItem', () => {
  it('appends an unselected entry at the end of its section', () => {
    const cv = buildCv();
    const next = toggleItem(cv, 'experience', 'e4', 'v4');
    expect(ids(next, 'experience')).toEqual(['e1', 'e2', 'e3', 'e4']);
    expect(next.sections[0].items[3]).toEqual({ entryId: 'e4', variantId: 'v4' });
    expect(ids(cv, 'experience')).toEqual(['e1', 'e2', 'e3']);
  });

  it('removes a selected entry', () => {
    expect(ids(toggleItem(buildCv(), 'experience', 'e2', 'v2'), 'experience')).toEqual(['e1', 'e3']);
  });

  it('keeps the section when its last item is removed', () => {
    const next = toggleItem(buildCv(), 'skill', 's1', 'sv1');
    expect(next.sections.map((s) => s.kind)).toEqual(['experience', 'skill', 'language']);
    expect(ids(next, 'skill')).toEqual([]);
  });

  it('appends a new section when the kind has none', () => {
    const next = toggleItem(buildCv(), 'hobby', 'h1', 'hv1');
    expect(next.sections.map((s) => s.kind)).toEqual(['experience', 'skill', 'language', 'hobby']);
    expect(next.sections[3].items).toEqual([{ entryId: 'h1', variantId: 'hv1' }]);
  });

  it('round-trips back to the original cv', () => {
    const cv = buildCv();
    const back = toggleItem(toggleItem(cv, 'experience', 'e4', 'v4'), 'experience', 'e4', 'v4');
    expect(back).toEqual(cv);
  });
});

describe('moveItem', () => {
  it('moves an item within its section', () => {
    const cv = buildCv();
    expect(ids(moveItem(cv, 'experience', 0, 2), 'experience')).toEqual(['e2', 'e3', 'e1']);
    expect(ids(moveItem(cv, 'experience', 2, 0), 'experience')).toEqual(['e3', 'e1', 'e2']);
    expect(ids(cv, 'experience')).toEqual(['e1', 'e2', 'e3']);
  });

  it('clamps the destination index', () => {
    expect(ids(moveItem(buildCv(), 'experience', 0, 99), 'experience')).toEqual(['e2', 'e3', 'e1']);
    expect(ids(moveItem(buildCv(), 'experience', 2, -5), 'experience')).toEqual(['e3', 'e1', 'e2']);
  });

  it('returns the cv unchanged for an out-of-range source or missing section', () => {
    const cv = buildCv();
    expect(moveItem(cv, 'experience', 3, 0)).toBe(cv);
    expect(moveItem(cv, 'experience', -1, 0)).toBe(cv);
    expect(moveItem(cv, 'hobby', 0, 1)).toBe(cv);
  });
});

describe('moveSection', () => {
  it('moves a section', () => {
    const cv = buildCv();
    expect(moveSection(cv, 0, 2).sections.map((s) => s.kind)).toEqual(['skill', 'language', 'experience']);
    expect(cv.sections.map((s) => s.kind)).toEqual(['experience', 'skill', 'language']);
  });

  it('clamps the destination and ignores an out-of-range source', () => {
    const cv = buildCv();
    expect(moveSection(cv, 2, -1).sections.map((s) => s.kind)).toEqual(['language', 'experience', 'skill']);
    expect(moveSection(cv, 5, 0)).toBe(cv);
  });
});

describe('setVariant', () => {
  it('changes the variant of the matching item only', () => {
    const cv = buildCv();
    const next = setVariant(cv, 'e2', 'v2b');
    expect(next.sections[0].items[1]).toEqual({ entryId: 'e2', variantId: 'v2b' });
    expect(next.sections[0].items[0]).toEqual({ entryId: 'e1', variantId: 'v1' });
    expect(cv.sections[0].items[1].variantId).toBe('v2');
  });
});
