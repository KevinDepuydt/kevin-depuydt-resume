import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { AtsCriterion, Cv, Entry, JobOffer, Library } from 'core/model';
import type { EvaluationResult } from 'core/assistant/evaluate';
import AtsPanel from 'pages/ats/AtsPanel';
import type { EvaluationHandle } from 'pages/assistant/useEvaluation';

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
  template: 'modern',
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
    await userEvent.click(screen.getByRole('button', { name: 'Activer « API » de Dev - Acme' }));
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
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter Dev - Acme (« API »)' }));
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

  const renderPanel = (c: Cv, lib: Library, o: JobOffer, onChange = vi.fn()) =>
    render(
      <MemoryRouter>
        <AtsPanel cv={c} library={lib} offer={o} overflowsOnePage={false} onChange={onChange} />
      </MemoryRouter>,
    );

  const structureItems = () => within(screen.getByRole('list', { name: 'Structure' })).getAllByRole('listitem');

  it('lists missing required criteria with a cap badge instead of a penalty', () => {
    renderPanel(cv, library, offer([crit('go', 'Golang', 'required'), crit('rust', 'Rust', 'required')]));
    const item = structureItems().find((li) => li.textContent?.includes('Critère obligatoire absent'))!;
    expect(item).toHaveTextContent('Critère obligatoire absent : Golang, Rust');
    expect(within(item).queryByText('max 75')).not.toBeInTheDocument();
    expect(item).not.toHaveTextContent('−');
  });

  it('shows the max 75 badge only when the score was actually capped', () => {
    const reacts = ['r1', 'r2', 'r3', 'r4'].map((id) => crit(id, 'React', 'required'));
    renderPanel(cv, library, { ...offer([...reacts, crit('go', 'Golang', 'required')]), title: 'Developer' });
    const item = structureItems().find((li) => li.textContent?.includes('Critère obligatoire absent'))!;
    expect(within(item).getByText('max 75')).toBeInTheDocument();
  });

  it('shows the over-repeated terms of a keyword stuffing issue', () => {
    const stuffed: Library = {
      ...library,
      entries: [
        {
          id: 'exp1',
          kind: 'experience',
          facts: { company: 'Acme' },
          variants: [variant('v1', 'Front', { title: 'Dev', description: ['React', 'React', 'React', 'React', 'React'] })],
        },
      ],
    };
    renderPanel(cv, stuffed, offer([crit('react', 'React', 'required')]));
    const item = structureItems().find((li) => li.textContent?.includes('Répétition de mots-clés'))!;
    expect(item).toHaveTextContent('Répétition de mots-clés : React');
    expect(within(item).getByText('−5')).toBeInTheDocument();
  });

  it('offers to switch to a headline that covers the offer title', async () => {
    const onChange = vi.fn();
    const lib: Library = {
      ...library,
      profile: {
        ...library.profile,
        headlines: [...library.profile.headlines, variant('h2', 'Frontend', { title: 'Frontend Engineer', introduction: 'Hi' })],
      },
    };
    renderPanel(cv, lib, { ...offer([crit('react', 'React', 'required')]), title: 'Frontend Engineer' }, onChange);
    expect(screen.getByText("Titre différent de l'offre")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: "Utiliser l'accroche « Frontend »" }));
    const next = (onChange.mock.calls[0][0] as (c: Cv) => Cv)(cv);
    expect(next.headlineVariantId).toBe('h2');
    expect(next.sections).toBe(cv.sections);
  });

  it('shows quantification and acronym advice, and hides the section when empty', () => {
    const lib: Library = {
      ...library,
      entries: [
        {
          id: 'exp1',
          kind: 'experience',
          facts: { company: 'Acme' },
          variants: [
            variant('v1', 'Front', {
              title: 'Dev',
              description: ['Setup CI/CD', 'Cut build time by 40%', 'Mentored juniors', 'Led 3 releases', 'Wrote docs'],
            }),
          ],
        },
      ],
    };
    const c: Cv = { ...cv, sections: [{ kind: 'experience', items: [{ entryId: 'exp1', variantId: 'v1' }] }] };
    const ci = { ...crit('ci', 'CI/CD', 'preferred'), synonyms: ['intégration continue'] };
    const { unmount } = renderPanel(c, lib, offer([ci]));
    expect(screen.getByText('Conseils')).toBeInTheDocument();
    expect(screen.getByText('2 puces chiffrées sur 5')).toBeInTheDocument();
    expect(screen.getByText('Ajouter aussi « intégration continue » (CI/CD)')).toBeInTheDocument();
    unmount();

    const none: Cv = { ...cv, sections: [{ kind: 'skill', items: [{ entryId: 'sk1', variantId: 'v1' }] }] };
    renderPanel(none, library, offer([crit('az', 'Azure', 'preferred')]));
    expect(screen.queryByText('Conseils')).not.toBeInTheDocument();
  });

  const latest: EvaluationResult = {
    n: 5,
    total: 5,
    mean: 58.8,
    stdDev: 3.7,
    min: 55,
    max: 64,
    unstable: false,
    criteria: [],
    signals: [],
    improvements: [],
    evaluatedAt: '2026-12-09T10:00:00.000Z',
  };
  const handle = (over: Partial<EvaluationHandle> = {}): EvaluationHandle => ({
    running: false,
    progress: null,
    start: vi.fn(async () => {}),
    latest: undefined,
    confirmDialog: null,
    ...over,
  });
  const renderWithEvaluation = (evaluation: EvaluationHandle) =>
    render(
      <MemoryRouter>
        <AtsPanel
          cv={cv}
          library={library}
          offer={offer([crit('react', 'React', 'required')])}
          overflowsOnePage={false}
          onChange={vi.fn()}
          evaluation={evaluation}
        />
      </MemoryRouter>,
    );

  it('shows the latest recruiter evaluation under the score', () => {
    renderWithEvaluation(handle({ latest }));
    expect(screen.getByText('Recruteurs : 58,8 ± 3,7 (9 déc.)')).toBeInTheDocument();
  });

  it('« Évaluer » starts an evaluation, and is unavailable while one runs', async () => {
    const idle = handle();
    const { unmount } = renderWithEvaluation(idle);
    expect(screen.queryByText(/Recruteurs :/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Évaluer' }));
    expect(idle.start).toHaveBeenCalledTimes(1);
    unmount();

    const busy = handle({ running: true, progress: { done: 2, total: 5 } });
    renderWithEvaluation(busy);
    expect(screen.getByText('Évaluation : 2/5 recruteurs…')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Évaluer' }));
    expect(busy.start).not.toHaveBeenCalled();
  });
});
