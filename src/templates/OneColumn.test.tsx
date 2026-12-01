import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResolvedCv } from 'core/resolve';
import CvDocument from 'templates/CvDocument';

function buildCv(): ResolvedCv {
  return {
    lang: 'fr',
    theme: 'default',
    template: 'one-column',
    showPhoto: true,
    name: 'Kevin Depuydt',
    contact: { email: 'me@example.com', phone: '0102030405', linkedin: '/in/me', github: '/me' },
    photo: new Blob(['photo'], { type: 'image/jpeg' }),
    headline: { title: 'Développeur', introduction: 'Intro.' },
    sections: [
      { kind: 'skill', items: [{ entryId: 's', variantId: 'v', facts: {}, text: { label: 'TypeScript' } }] },
      {
        kind: 'experience',
        items: [
          {
            entryId: 'e',
            variantId: 'v',
            facts: { company: 'Axiome' },
            text: { title: 'Dev', date: '2020', type: 'CDI', location: 'Bidart', technologies: 'React', description: 'Desc' },
          },
        ],
      },
    ],
    warnings: [],
  };
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:photo');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  // @ts-expect-error -- removing the test stubs
  delete URL.createObjectURL;
  // @ts-expect-error -- removing the test stubs
  delete URL.revokeObjectURL;
});

describe('OneColumn', () => {
  it('renders contact as plain text', () => {
    const { container } = render(<CvDocument cv={buildCv()} />);
    expect(container.textContent).toContain('me@example.com');
    expect(container.textContent).toContain('0102030405');
  });

  it('renders sections in cv order', () => {
    render(<CvDocument cv={buildCv()} />);
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual(['Compétences', 'Expérience professionnelle']);
  });

  it('contains no table element', () => {
    const { container } = render(<CvDocument cv={buildCv()} />);
    expect(container.querySelector('table')).toBeNull();
  });
});
