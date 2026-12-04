import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { AtsCriterion, Cv, Entry, JobOffer, Library } from 'core/model';
import AtsPanel from 'pages/ats/AtsPanel';

const variant = (id: string, name: string, fr: Record<string, string | string[]>) => ({
  id,
  name,
  content: { fr, en: {} },
});

const entries: Entry[] = [
  {
    id: 'exp1',
    kind: 'experience',
    facts: { company: 'Acme' },
    variants: [
      variant('v1', 'Front', { title: 'Dev', description: ['Built apps with React'] }),
      variant('v2', 'API', { title: 'Dev', description: ['Built GraphQL APIs'] }),
    ],
  },
  { id: 'sk1', kind: 'skill', facts: {}, variants: [variant('v1', 'Défaut', { label: 'Azure' })] },
];

const library: Library = {
  profile: {
    name: 'N',
    contact: { email: 'a@b.c', phone: '123', linkedin: '', github: '' },
    headlines: [variant('h', 'Défaut', { title: 'Developer', introduction: 'Hello' })],
  },
  entries,
};

const cv: Cv = {
  id: 'cv',
  name: 'cv',
  lang: 'fr',
  theme: 'default',
  template: 'one-column',
  showPhoto: false,
  headlineVariantId: 'h',
  sections: [
    { kind: 'experience', items: [{ entryId: 'exp1', variantId: 'v1' }] },
    { kind: 'skill', items: [{ entryId: 'sk1', variantId: 'v1' }] },
  ],
  offerId: 'o',
  updatedAt: '',
};

const crit = (id: string, label: string, importance: AtsCriterion['importance']): AtsCriterion => ({
  id,
  label,
  synonyms: [],
  category: 'hardSkill',
  importance,
});

const offer = (criteria?: AtsCriterion[]): JobOffer => ({ id: 'o', title: 't', rawText: '', criteria });

describe('AtsPanel', () => {
  it('shows score and missing required criteria first', () => {
    const o = offer([crit('react', 'React', 'required'), crit('gql', 'GraphQL', 'preferred'), crit('go', 'Golang', 'required')]);
    render(
      <MemoryRouter>
        <AtsPanel cv={cv} library={library} offer={o} overflowsOnePage={false} onChange={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText('Score ATS')).toHaveTextContent(/^\d+ \/ 100$/);
    expect(screen.getByText(/Mots-clés : \d+ \/ 100/)).toBeInTheDocument();
    const items = within(screen.getByRole('list', { name: 'Critères' })).getAllByRole('listitem', {});
    const labels = items.filter((li) => li.querySelector('strong')).map((li) => li.querySelector('strong')!.textContent);
    expect(labels).toEqual(['Golang', 'GraphQL', 'React']);
  });

  it('clicking a suggestion updates the cv variant', async () => {
    const onChange = vi.fn();
    const o = offer([crit('gql', 'GraphQL', 'required')]);
    render(
      <MemoryRouter>
        <AtsPanel cv={cv} library={library} offer={o} overflowsOnePage={false} onChange={onChange} />
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Activer « API » de Dev — Acme' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    const next = (onChange.mock.calls[0][0] as (c: Cv) => Cv)(cv);
    expect(next.sections[0].items[0]).toEqual({ entryId: 'exp1', variantId: 'v2' });
  });

  it('adds an unselected entry with the suggested variant', async () => {
    const onChange = vi.fn();
    const o = offer([crit('gql', 'GraphQL', 'required')]);
    const withoutExp: Cv = { ...cv, sections: [{ kind: 'skill', items: [{ entryId: 'sk1', variantId: 'v1' }] }] };
    render(
      <MemoryRouter>
        <AtsPanel cv={withoutExp} library={library} offer={o} overflowsOnePage={false} onChange={onChange} />
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter Dev — Acme (« API »)' }));
    const next = (onChange.mock.calls[0][0] as (c: Cv) => Cv)(withoutExp);
    expect(next.sections.find((s) => s.kind === 'experience')?.items).toEqual([{ entryId: 'exp1', variantId: 'v2' }]);
  });

  it('no criteria → link to offer', () => {
    render(
      <MemoryRouter>
        <AtsPanel cv={cv} library={library} offer={offer([])} overflowsOnePage={false} onChange={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Aucun critère extrait pour cette offre.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "Voir l'offre" })).toHaveAttribute('href', '/offers');
  });

  it('renders nothing while the offer loads and a message when it is missing', () => {
    const { container, rerender } = render(
      <MemoryRouter>
        <AtsPanel cv={cv} library={library} offer={undefined} overflowsOnePage={false} onChange={vi.fn()} />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
    rerender(
      <MemoryRouter>
        <AtsPanel cv={cv} library={library} offer={null} overflowsOnePage={false} onChange={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Offre introuvable')).toBeInTheDocument();
  });

  it('labels a partially found criterion with partial credit and its zones', () => {
    render(
      <MemoryRouter>
        <AtsPanel cv={cv} library={library} offer={offer([crit('az', 'Azure', 'preferred')])} overflowsOnePage={false} onChange={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByText('souhaité · crédit partiel (compétences)')).toBeInTheDocument();
  });

  it('colors the score by threshold', () => {
    const levelFor = (criteria: AtsCriterion[]) => {
      const { unmount } = render(
        <MemoryRouter>
          <AtsPanel cv={cv} library={library} offer={offer(criteria)} overflowsOnePage={false} onChange={vi.fn()} />
        </MemoryRouter>,
      );
      const level = screen.getByLabelText('Score ATS').getAttribute('data-level');
      unmount();
      return level;
    };
    expect(levelFor([crit('go', 'Golang', 'required')])).toBe('low');
    expect(levelFor([crit('az', 'Azure', 'preferred')])).toBe('medium');
    expect(levelFor([crit('react', 'React', 'required')])).toBe('high');
  });
});
