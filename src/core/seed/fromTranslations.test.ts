import { describe, expect, it } from 'vitest';
import en from '../../../scripts/legacy/en.json';
import fr from '../../../scripts/legacy/fr.json';
import { fromTranslations } from 'core/seed/fromTranslations';
import type { LegacyTranslations } from 'core/seed/fromTranslations';

const frT = fr as unknown as LegacyTranslations;
const enT = en as unknown as LegacyTranslations;

describe('fromTranslations', () => {
  it('creates all experiences, only the visible ones in the cv', () => {
    const { library, cv } = fromTranslations(frT, enT);
    const total = frT.professional.experiences.list.length;
    const visible = frT.professional.experiences.list.filter((e) => e.show !== false).length;
    expect(total).toBe(9);
    expect(library.entries.filter((e) => e.kind === 'experience')).toHaveLength(total);
    expect(cv.sections.find((s) => s.kind === 'experience')!.items).toHaveLength(visible);
  });

  it('pairs fr and en by index', () => {
    const { library } = fromTranslations(frT, enT);
    const exp0 = library.entries.find((e) => e.id === 'exp-0')!;
    expect(exp0.variants[0].content.fr.type).toBe('CDI');
    expect(exp0.variants[0].content.en.type).toBe('Permanent contract');
  });

  it('puts references in library only', () => {
    const { library, cv } = fromTranslations(frT, enT);
    expect(library.entries.filter((e) => e.kind === 'reference')).toHaveLength(frT.references.list.length);
    expect(cv.sections.some((s) => s.kind === 'reference')).toBe(false);
  });

  it('keeps the {{years}} placeholder and orders sections like Wrapper', () => {
    const { library, cv } = fromTranslations(frT, enT);
    expect(library.profile.headlines[0].content.fr.introduction).toContain('{{years}}');
    expect(cv.sections.map((s) => s.kind)).toEqual(['skill', 'softSkill', 'language', 'hobby', 'experience', 'education']);
  });

  it('throws naming the list when lengths differ', () => {
    const broken = { ...enT, hobbies: { ...enT.hobbies, list: enT.hobbies.list.slice(1) } };
    expect(() => fromTranslations(frT, broken)).toThrow('hobbies.list');
  });

  it('is deterministic', () => {
    expect(fromTranslations(frT, enT)).toEqual(fromTranslations(frT, enT));
  });
});
