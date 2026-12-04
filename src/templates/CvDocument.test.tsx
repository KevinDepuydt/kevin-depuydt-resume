import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResolvedCv, ResolvedItem } from 'core/resolve';
import CvDocument from 'templates/CvDocument';

const PHOTO_URL = 'blob:photo-url';

function item(entryId: string, text: ResolvedItem['text'], facts: Record<string, string> = {}): ResolvedItem {
  return { entryId, variantId: `${entryId}-v`, facts, text };
}

function buildCv(overrides: Partial<ResolvedCv> = {}): ResolvedCv {
  return {
    lang: 'fr',
    theme: 'default',
    template: 'two-columns',
    showPhoto: true,
    name: 'Kevin Depuydt',
    contact: { email: 'me@example.com', phone: '0102030405', linkedin: '/in/me', github: '/me' },
    photo: new Blob(['photo'], { type: 'image/jpeg' }),
    headline: { title: 'Développeur Front-End Senior', introduction: 'Intro depuis 10 ans.' },
    sections: [
      { kind: 'language', items: [item('lang-0', { label: 'Anglais' })] },
      { kind: 'skill', items: [item('skill-0', { label: 'TypeScript' })] },
      {
        kind: 'education',
        items: [
          item(
            'edu-0',
            { date: '2012', diploma: 'Master', diplomaDetails: 'Informatique', location: 'Lille' },
            { school: 'Université' },
          ),
        ],
      },
      {
        kind: 'experience',
        items: [
          item(
            'exp-0',
            {
              title: 'Développeur',
              date: '2020 - 2024',
              type: 'CDI',
              location: 'Bidart',
              technologies: 'React',
              description: 'Une description',
              context: '',
              details: [],
            },
            { company: 'Axiome' },
          ),
        ],
      },
    ],
    warnings: [],
    ...overrides,
  };
}

// jsdom does not implement object URLs.
beforeEach(() => {
  URL.createObjectURL = vi.fn(() => PHOTO_URL);
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  // @ts-expect-error -- removing the test stubs
  delete URL.createObjectURL;
  // @ts-expect-error -- removing the test stubs
  delete URL.revokeObjectURL;
});

describe('CvDocument', () => {
  it('renders sections in given order with fr titles', () => {
    render(<CvDocument cv={buildCv()} />);
    const titles = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual(['Contact', 'Langues', 'Compétences', 'Formation', 'Expérience professionnelle']);
    expect(screen.getByText('Kevin Depuydt')).toBeInTheDocument();
    expect(screen.getByText('Développeur Front-End Senior')).toBeInTheDocument();
    expect(screen.getByText('Intro depuis 10 ans.')).toBeInTheDocument();
    expect(screen.getByText('Anglais')).toBeInTheDocument();
    expect(screen.getByText('Développeur - Axiome')).toBeInTheDocument();
    expect(screen.getByText('Une description')).toBeInTheDocument();
    expect(screen.getByText('Université')).toBeInTheDocument();
    expect(screen.getByText('me@example.com')).toBeInTheDocument();
  });

  it('renders en titles when the cv is in english', () => {
    render(<CvDocument cv={buildCv({ lang: 'en' })} />);
    const titles = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual(['Contact', 'Languages', 'Skills', 'Education', 'Professional experience']);
  });

  it('renders experience context + details when description is empty', () => {
    const cv = buildCv({
      sections: [
        {
          kind: 'experience',
          items: [
            item(
              'exp-1',
              {
                title: 'Dev',
                date: '2018',
                type: 'CDI',
                location: 'Lille',
                technologies: 'JS',
                description: '',
                context: 'Le contexte',
                details: ['Détail 1', 'Détail 2'],
              },
              { company: 'ACME' },
            ),
          ],
        },
      ],
    });
    render(<CvDocument cv={cv} />);
    expect(screen.getByText('Le contexte')).toBeInTheDocument();
    expect(screen.getByText('Détail 1')).toBeInTheDocument();
    expect(screen.getByText('Détail 2')).toBeInTheDocument();
  });

  it('shows the photo from the blob when showPhoto is true', async () => {
    const { container } = render(<CvDocument cv={buildCv()} />);
    expect(await screen.findByText('Kevin Depuydt')).toBeInTheDocument();
    expect(container.querySelector(`[src="${PHOTO_URL}"]`)).not.toBeNull();
  });

  it('hides photo when showPhoto is false', () => {
    const { container } = render(<CvDocument cv={buildCv({ showPhoto: false })} />);
    expect(container.querySelector(`[src="${PHOTO_URL}"]`)).toBeNull();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it.each(['two-columns', 'one-column'] as const)('marks its root for style isolation (%s)', (template) => {
    const { container } = render(<CvDocument cv={buildCv({ template })} />);
    expect(container.firstElementChild).toHaveAttribute('data-cv-root');
  });
});
