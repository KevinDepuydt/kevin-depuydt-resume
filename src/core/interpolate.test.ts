import { interpolate } from 'core/interpolate';

describe('interpolate', () => {
  it('replaces known variables', () => {
    expect(interpolate('Depuis {{years}} ans', { years: 8 })).toBe('Depuis 8 ans');
  });

  it('leaves unknown variables intact', () => {
    expect(interpolate('Hello {{who}}', {})).toBe('Hello {{who}}');
  });
});
