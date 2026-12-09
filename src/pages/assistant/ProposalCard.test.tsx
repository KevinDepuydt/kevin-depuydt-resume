import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cv, JobOffer, Library, TextFields } from 'core/model';
import type { ChatMessage } from 'core/assistant/conversation';
import { fingerprintsFor, type AssistantState, type Proposal } from 'core/assistant/proposal';
import { previewProposal } from 'core/assistant/preview';
import ProposalCard from 'pages/assistant/ProposalCard';
import * as repository from 'db/repository';

vi.mock('db/repository');
vi.mock('core/assistant/preview', async (orig) => {
  const actual = await orig<typeof import('core/assistant/preview')>();
  return { ...actual, previewProposal: vi.fn(actual.previewProposal) };
});
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

const loc = <T extends TextFields>(fr: T, en: T) => ({ fr, en });

const library: Library = {
  profile: {
    name: 'N',
    contact: { email: 'e', phone: 'p', linkedin: 'l', github: 'g' },
    headlines: [
      { id: 'h1', name: 'Défaut', cvId: 'cv1', content: loc({ title: 'Dev', introduction: 'Intro fr' }, { title: 'Dev', introduction: 'Intro en' }) },
    ],
  },
  entries: [
    {
      id: 'exp-0',
      kind: 'experience',
      facts: { company: 'Acme' },
      dossier: '## Contexte\nA\n',
      variants: [{ id: 'v0', name: 'v0', cvId: 'cv1', content: loc({ title: 'Dev web', description: 'Travail' }, { title: 'Web dev', description: 'Work' }) }],
    },
  ],
};

const cv: Cv = {
  id: 'cv1', name: 'CV 1', lang: 'fr', theme: 'default', template: 'modern', showPhoto: false,
  headlineVariantId: 'h1', offerId: 'o1',
  sections: [{ kind: 'experience', items: [{ entryId: 'exp-0', variantId: 'v0' }] }],
  updatedAt: '',
};

const state: AssistantState = { library, cvs: [cv] };

const offer: JobOffer = {
  id: 'o1', title: 'Dev', rawText: '', lang: 'fr',
  criteria: [{ id: 'c1', label: 'Kafka', synonyms: [], category: 'hardSkill', importance: 'required' }],
};

const headlineBody: Proposal['body'] = {
  type: 'headline',
  content: loc({ title: 'Dev', introduction: 'Kafka fr' }, { title: 'Dev', introduction: 'Kafka en' }),
};

function message(body: Proposal['body'], extra: Partial<Extract<ChatMessage, { role: 'proposal' }>> = {}, s = state) {
  const proposal: Proposal = {
    id: 'p', cvId: 'cv1', createdAt: '', rationale: 'Ajoute Kafka à l’accroche', usesChatFacts: false, body,
    fingerprints: fingerprintsFor(body, cv, s),
  };
  return { id: 'm1', role: 'proposal' as const, proposal, status: 'pending' as const, createdAt: '', ...extra };
}

const setup = (msg = message(headlineBody), s = state, onRephrase = vi.fn()) => {
  render(<ProposalCard message={msg} cvId="cv1" state={s} offer={offer} vars={{}} onRephrase={onRephrase} />);
  return onRephrase;
};

beforeEach(() => vi.resetAllMocks());

describe('ProposalCard', () => {
  it('shows target, rationale, CV-language diff and score and words lines', () => {
    const msg = message(headlineBody);
    setup(msg);
    const preview = previewProposal(msg.proposal, state, offer, {}, new Date());
    expect(screen.getByText('Accroche')).toBeInTheDocument();
    expect(screen.getByText('Ajoute Kafka à l’accroche')).toBeInTheDocument();
    expect(screen.getByText('Intro fr')).toBeInTheDocument();
    expect(screen.getByText('Kafka fr')).toBeInTheDocument();
    expect(screen.getByText(`Score ATS : ${preview.score!.before} → ${preview.score!.after}`)).toBeInTheDocument();
    expect(screen.getByText(`Mots : ${preview.wordsBefore} → ${preview.wordsAfter}`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Voir en anglais' })).toBeInTheDocument();
  });

  it('labels the structure issues the proposal adds or removes in French', () => {
    vi.mocked(previewProposal).mockReturnValue({
      target: 'Accroche',
      diffs: [],
      score: { before: 60, after: 55, addedIssues: ['keywordStuffing'], removedIssues: ['titleMismatch'] },
      wordsBefore: 10,
      wordsAfter: 12,
    });
    setup();
    expect(screen.getByText('+ Répétition de mots-clés')).toBeInTheDocument();
    expect(screen.getByText("− Titre différent de l'offre")).toBeInTheDocument();
    expect(screen.queryByText(/keywordStuffing/)).not.toBeInTheDocument();
  });

  it('applies on click', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Appliquer' }));
    expect(repository.applyProposalMessage).toHaveBeenCalledWith('cv1', 'm1');
  });

  it('disables Appliquer when stale', () => {
    const changed: AssistantState = structuredClone(state);
    changed.library.profile.headlines[0].content.fr.introduction = 'Autre';
    setup(message(headlineBody), changed);
    expect(screen.getByRole('button', { name: 'Appliquer' })).toBeDisabled();
    expect(screen.getByText('Les données ont changé depuis cette proposition')).toBeInTheDocument();
  });

  it('offers only Ignorer and Reformuler when the proposal can no longer be applied', async () => {
    const body: Proposal['body'] = { type: 'entryVariant', entryId: 'gone', content: loc({ title: 'x' }, { title: 'x' }) };
    const onRephrase = setup(message(body));
    expect(screen.getByText('Proposition')).toBeInTheDocument();
    expect(screen.getByText('Cette proposition ne peut plus être appliquée')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Appliquer' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ignorer' }));
    expect(repository.setProposalStatus).toHaveBeenCalledWith('cv1', 'm1', 'ignored');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Reformuler' })).toBeEnabled());
    await userEvent.click(screen.getByRole('button', { name: 'Reformuler' }));
    expect(onRephrase).toHaveBeenCalledOnce();
  });

  it('calls onRephrase with the proposal', async () => {
    const msg = message(headlineBody);
    const onRephrase = setup(msg);
    await userEvent.click(screen.getByRole('button', { name: 'Reformuler' }));
    expect(onRephrase).toHaveBeenCalledWith(msg.proposal);
  });

  it('reverts an applied proposal that replaced text', async () => {
    const msg = message(headlineBody, { status: 'applied', replaced: [{ key: 'headline/h1', previous: library.profile.headlines[0] }] });
    setup(msg);
    expect(screen.getByText('Appliquée')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Appliquer' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Rétablir le texte précédent' }));
    expect(repository.revertProposalMessage).toHaveBeenCalledWith('cv1', 'm1');
  });

  it('shows a status badge for ignored, not chosen and reverted proposals', () => {
    for (const [status, label] of [['ignored', 'Ignorée'], ['notChosen', 'Non retenue'], ['reverted', 'Rétablie']] as const) {
      const { unmount } = render(
        <ProposalCard message={message(headlineBody, { status })} cvId="cv1" state={state} offer={offer} vars={{}} onRephrase={vi.fn()} />,
      );
      expect(screen.getByText(label)).toBeInTheDocument();
      unmount();
    }
  });

  it('saves the edited dossier text before applying', async () => {
    const order: string[] = [];
    vi.mocked(repository.updateProposalDossierText).mockImplementation(async () => void order.push('update'));
    vi.mocked(repository.applyProposalMessage).mockImplementation(async () => void order.push('apply'));
    const body: Proposal['body'] = {
      type: 'group',
      parts: [
        { type: 'entryVariant', entryId: 'exp-0', content: loc({ title: 'Dev web', description: 'Nouveau' }, { title: 'Web dev', description: 'New' }) },
        { type: 'dossier', entryId: 'exp-0', section: 'Projets', text: 'Q' },
      ],
    };
    setup(message(body));
    const box = screen.getByRole('textbox', { name: /Dossier/ });
    await userEvent.clear(box);
    await userEvent.type(box, 'Texte corrigé');
    await userEvent.click(screen.getByRole('button', { name: 'Appliquer' }));
    expect(repository.updateProposalDossierText).toHaveBeenCalledWith('cv1', 'm1', 1, 'Texte corrigé');
    expect(order).toEqual(['update', 'apply']);
  });

  it('shows an error toast when applying fails', async () => {
    const { toast } = await import('sonner');
    vi.mocked(repository.applyProposalMessage).mockRejectedValue(new Error('boom'));
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Appliquer' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Échec de l'application : boom"));
  });

  it('keeps target, rationale and badge of an applied card whose preview would throw, without computing it', () => {
    vi.mocked(previewProposal).mockClear();
    const body: Proposal['body'] = { type: 'entryVariant', entryId: 'exp-0', content: loc({ title: 'x' }, { title: 'x' }) };
    const gone: AssistantState = { ...state, library: { ...library, entries: library.entries.map((e) => ({ ...e, variants: [] })) } };
    setup(message(body, { status: 'applied' }), { ...gone, cvs: [{ ...cv, sections: [] }] });
    expect(screen.getByText(/^Expérience/)).toBeInTheDocument();
    expect(screen.getByText('Ajoute Kafka à l’accroche')).toBeInTheDocument();
    expect(screen.getByText('Appliquée')).toBeInTheDocument();
    expect(previewProposal).not.toHaveBeenCalled();
  });

  it('passes the edited proposal to onRephrase', async () => {
    const body: Proposal['body'] = { type: 'dossier', entryId: 'exp-0', section: 'Projets', text: 'Q' };
    const onRephrase = setup(message(body));
    const box = screen.getByRole('textbox', { name: /Dossier/ });
    await userEvent.clear(box);
    await userEvent.type(box, 'Édité');
    await userEvent.click(screen.getByRole('button', { name: 'Reformuler' }));
    expect(onRephrase.mock.calls[0][0].body).toMatchObject({ type: 'dossier', text: 'Édité' });
  });
});
