import { cleanOfferTitle, titleCovered } from 'core/ats/title';

describe('cleanOfferTitle', () => {
  it.each([
    ['Développeur React H/F – CDI – Paris (télétravail)', 'Développeur React'],
    ['Lead Dev | Fullstack', 'Lead Dev'],
    ['Senior Front-end Engineer (F/M)', 'Senior Front-end Engineer'],
    ['Développeur Front-end, Bordeaux', 'Développeur Front-end'],
    ['Développeur React [CDI]', 'Développeur React'],
  ])('%s -> %s', (input, expected) => {
    expect(cleanOfferTitle(input)).toBe(expected);
  });
});

describe('titleCovered', () => {
  it('is true when every significant word is in the headline title', () => {
    expect(titleCovered('Développeur React H/F', 'Développeur Front-end React Senior')).toBe(true);
  });

  it('is false when a significant word is missing', () => {
    expect(titleCovered('Développeur React', 'Ingénieur Front-end')).toBe(false);
  });

  it('is true for an empty cleaned title', () => {
    expect(titleCovered('H/F', 'Developer')).toBe(true);
  });
});
