import { describe, expect, it } from 'vitest';
import { appendToDossier } from 'core/assistant/dossier';

const DOSSIER = '## Contexte\nA\n\n## Technologies et méthodes\n- React.\n\n## À ne pas dire\nX\n';

describe('appendToDossier', () => {
  it('creates the section in an empty dossier', () => {
    expect(appendToDossier(undefined, 'Technologies et méthodes', '- Git.')).toBe('## Technologies et méthodes\n- Git.\n');
    expect(appendToDossier('', 'Technologies et méthodes', '- Git.')).toBe('## Technologies et méthodes\n- Git.\n');
  });

  it('appends at the end of an existing section and changes nothing else', () => {
    expect(appendToDossier(DOSSIER, 'Technologies et méthodes', '- Git.')).toBe(
      '## Contexte\nA\n\n## Technologies et méthodes\n- React.\n- Git.\n\n## À ne pas dire\nX\n',
    );
  });

  it('appends to the last section', () => {
    expect(appendToDossier(DOSSIER, 'À ne pas dire', 'Y')).toBe(
      '## Contexte\nA\n\n## Technologies et méthodes\n- React.\n\n## À ne pas dire\nX\nY\n',
    );
  });

  it('adds a missing section at the end, after a blank line', () => {
    expect(appendToDossier(DOSSIER, 'Projets', '### P\n- Stack : Go')).toBe(`${DOSSIER}\n## Projets\n### P\n- Stack : Go\n`);
    expect(appendToDossier('## Contexte\nA', 'Projets', 'B')).toBe('## Contexte\nA\n\n## Projets\nB\n');
  });

  it('does not mistake a ### sub-heading for a section', () => {
    const d = '## Projets\n### P1\n- a\n\n## Contexte\nC\n';
    expect(appendToDossier(d, 'Projets', '### P2')).toBe('## Projets\n### P1\n- a\n### P2\n\n## Contexte\nC\n');
  });
});
