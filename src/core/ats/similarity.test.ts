import { tfidfCosine } from 'core/ats/similarity';

describe('tfidfCosine', () => {
  it('is 1 for identical texts', () => {
    expect(tfidfCosine('x y', 'x y')).toBe(1);
  });
  it('is 0 for texts without common term', () => {
    expect(tfidfCosine('react', 'cobol')).toBe(0);
  });
  it('is 0 when a text is empty', () => {
    expect(tfidfCosine('', 'react')).toBe(0);
    expect(tfidfCosine('', '')).toBe(0);
  });
  it('ignores stopwords and accents', () => {
    expect(tfidfCosine('le développeur', 'developpeur de la')).toBe(1);
  });
  it('is between 0 and 1 for partial overlap', () => {
    const value = tfidfCosine('react typescript node\n\nvue', 'react python\n\nvue angular');
    expect(value).toBeGreaterThan(0);
    expect(value).toBeLessThan(1);
  });
});
