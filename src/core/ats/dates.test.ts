import { isRecent, parseExperienceEnd } from 'core/ats/dates';

describe('parseExperienceEnd', () => {
  it("returns 'present' for open-ended periods", () => {
    expect(parseExperienceEnd("07/2024 - Aujourd'hui")).toBe('present');
    expect(parseExperienceEnd('07/2024 - Today')).toBe('present');
    expect(parseExperienceEnd('Depuis 2022')).toBe('present');
    expect(parseExperienceEnd('03/2018 - Present')).toBe('present');
  });

  it('parses month/year and year ends', () => {
    expect(parseExperienceEnd('03/2018 - 06/2021')).toEqual(new Date(2021, 5, 1));
    expect(parseExperienceEnd('2019 - 2021')).toEqual(new Date(2021, 11, 31));
    expect(parseExperienceEnd('2019 – 2021')).toEqual(new Date(2021, 11, 31));
    expect(parseExperienceEnd('2019 - Known')).toBeUndefined();
    expect(parseExperienceEnd('2021')).toEqual(new Date(2021, 11, 31));
  });

  it('returns undefined when unreadable', () => {
    expect(parseExperienceEnd('')).toBeUndefined();
    expect(parseExperienceEnd('n/a')).toBeUndefined();
  });
});

describe('isRecent', () => {
  const now = new Date(2026, 11, 5);
  it('is true for recent, present, missing or unreadable dates', () => {
    expect(isRecent('03/2018 - 06/2021', now)).toBe(true);
    expect(isRecent('2024 - Today', now)).toBe(true);
    expect(isRecent(undefined, now)).toBe(true);
    expect(isRecent('n/a', now)).toBe(true);
  });
  it('uses calendar-year granularity at the boundary', () => {
    expect(isRecent('2021', now)).toBe(true);
    expect(isRecent('2020', now)).toBe(false);
  });
  it('is false for old periods', () => {
    expect(isRecent('2015 - 2019', now)).toBe(false);
  });
});
