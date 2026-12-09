import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ResolvedCv } from 'core/resolve';
import CvDocument from 'templates/CvDocument';
import { cvToSections } from 'core/ats/text';

function buildCv(): ResolvedCv {
  return {
    lang: 'fr',
    theme: 'default',
    template: 'modern',
    showPhoto: false,
    name: 'Kevin Depuydt',
    contact: { email: 'me@example.com', phone: '0102030405', linkedin: '/in/me', github: '/me' },
    headline: { title: 'Développeur Front-End React Senior', introduction: 'Intro.' },
    sections: [
      {
        kind: 'experience',
        items: [
          {
            entryId: 'e',
            variantId: 'v',
            facts: { company: 'Axiome' },
            text: {
              title: 'Dev',
              date: '07/2024 - Aujourd\'hui',
              type: 'CDI',
              location: 'Bidart',
              technologies: 'React',
              description: '',
              context: 'Contexte.',
              details: ['Puce un.', 'Puce deux.'],
            },
          },
        ],
      },
      { kind: 'skill', items: [{ entryId: 's', variantId: 'v', facts: {}, text: { label: 'Front-end : React, Vite' } }] },
      {
        kind: 'softSkill',
        items: [
          { entryId: 'a', variantId: 'v', facts: {}, text: { label: 'Autonome' } },
          { entryId: 'b', variantId: 'v', facts: {}, text: { label: 'Polyvalent' } },
        ],
      },
      { kind: 'hobby', items: [] },
    ],
    warnings: [],
  };
}

describe('Modern', () => {
  it('renders header, contact and sections in cv order, skipping empty ones', () => {
    const { container } = render(<CvDocument cv={buildCv()} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Kevin Depuydt');
    expect(container.textContent).toContain('me@example.com · 0102030405 · linkedin.com/in/me · github.com/me');
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual(['Expérience professionnelle', 'Compétences', 'Soft skills']);
  });

  it('prints context and details when the description is empty', () => {
    const { container } = render(<CvDocument cv={buildCv()} />);
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toContain('Puce deux.');
    expect(container.textContent).toContain('Contexte.');
    expect(container.textContent).toContain('Axiome');
  });

  it('uses plain markup: no table, no image without photo', () => {
    const { container } = render(<CvDocument cv={buildCv()} />);
    expect(container.querySelector('table')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
  });

  it('is read by the ATS in cv order like the one-column template', () => {
    const kinds = cvToSections(buildCv()).map((s) => s.kind ?? s.zone);
    expect(kinds).toEqual(['headline', 'experience', 'skill', 'softSkill', 'softSkill']);
  });
});
