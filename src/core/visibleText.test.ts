import { visibleTextFields } from 'core/visibleText';

describe('visibleTextFields', () => {
  it('keeps the description and drops context and details of an experience that has one', () => {
    expect(visibleTextFields('experience', { title: 'Dev', description: 'D', context: 'C', details: ['x'] })).toEqual({
      title: 'Dev',
      description: 'D',
    });
  });

  it('drops the empty description and keeps context and details otherwise', () => {
    expect(visibleTextFields('experience', { title: 'Dev', description: '', context: 'C', details: ['x'] })).toEqual({
      title: 'Dev',
      context: 'C',
      details: ['x'],
    });
  });

  it('treats an empty description list as empty', () => {
    expect(visibleTextFields('experience', { description: [], details: ['x'] })).toEqual({ details: ['x'] });
  });

  it('returns other kinds unchanged', () => {
    const text = { label: 'TS', description: 'd', details: ['x'] };
    expect(visibleTextFields('skill', text)).toEqual(text);
  });
});
