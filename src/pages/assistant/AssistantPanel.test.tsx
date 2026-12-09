import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cv, Library, TextFields } from 'core/model';
import { fingerprintsFor, type Proposal } from 'core/assistant/proposal';
import { runAssistantTurn } from 'core/assistant/engine';
import { ExtractionError } from 'core/ats/extract';
import { db } from 'db/db';
import { appendMessages, getActiveConversation, saveCv, saveProfile, setSetting } from 'db/repository';
import AssistantPanel from 'pages/assistant/AssistantPanel';

vi.mock('core/assistant/engine');

const loc = <T extends TextFields>(fr: T, en: T) => ({ fr, en });

const library: Library = {
  profile: {
    name: 'Kevin Depuydt',
    contact: { email: 'me@example.com', phone: '0600', linkedin: '', github: '' },
    headlines: [{ id: 'h1', name: 'Défaut', content: loc({ title: 'Dev', introduction: 'Intro longue' }, { title: 'Dev', introduction: 'Long intro' }) }],
  },
  entries: [],
};

const cv: Cv = {
  id: 'cv1',
  name: 'Mon CV',
  lang: 'fr',
  theme: 'default',
  template: 'modern',
  showPhoto: false,
  headlineVariantId: 'h1',
  sections: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const headlineBody: Proposal['body'] = {
  type: 'headline',
  content: loc({ title: 'Dev', introduction: 'Intro courte' }, { title: 'Dev', introduction: 'Short intro' }),
};

const proposal: Proposal = {
  id: 'p1',
  cvId: 'cv1',
  createdAt: '2026-12-09T00:00:00.000Z',
  rationale: 'Accroche plus courte',
  usesChatFacts: false,
  body: headlineBody,
  fingerprints: fingerprintsFor(headlineBody, cv, { library, cvs: [cv] }),
};

function renderPanel() {
  return render(
    <MemoryRouter>
      <AssistantPanel cv={cv} library={library} cvs={[cv]} offer={null} />
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  vi.resetAllMocks();
  await db.delete();
  await db.open();
  await saveProfile(library.profile);
  await saveCv(cv);
  vi.mocked(runAssistantTurn).mockImplementation(async (input) => {
    if (!input.apiKey.trim()) throw new ExtractionError('noApiKey');
    input.onText('Voici une version plus courte.');
    input.onProposal(proposal);
    return { text: 'Voici une version plus courte.', proposals: [proposal], stoppedAtLimit: false };
  });
});

describe('AssistantPanel', () => {
  it('sends a message and shows the reply and a proposal card', async () => {
    await setSetting('anthropicApiKey', 'sk-test');
    renderPanel();
    userEvent.type(await screen.findByRole('textbox', { name: 'Message' }), 'Raccourcis l’accroche{enter}');

    expect(await screen.findByText('Raccourcis l’accroche')).toBeInTheDocument();
    // The card only appears once the reply is stored (the streamed text is replaced at that point).
    expect(await screen.findByText('Accroche plus courte')).toBeInTheDocument();
    expect(screen.getByText('Voici une version plus courte.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Appliquer' })).toBeInTheDocument();

    const input = vi.mocked(runAssistantTurn).mock.calls[0][0];
    expect(input).toMatchObject({ apiKey: 'sk-test', cvId: 'cv1', userText: 'Raccourcis l’accroche', history: [], offer: undefined });
    expect(input.state.cvs).toEqual([cv]);
    expect(input.rules).toContain('#');
    const stored = (await getActiveConversation('cv1'))!.messages;
    expect(stored.map((m) => m.role)).toEqual(['user', 'assistant', 'proposal']);
    expect(stored[2]).toMatchObject({ role: 'proposal', status: 'pending', proposal: { id: 'p1' } });
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('');
  });

  it('asks for a rephrasing from a card', async () => {
    await setSetting('anthropicApiKey', 'sk-test');
    await appendMessages('cv1', [{ id: 'm1', role: 'proposal', proposal, status: 'pending', createdAt: '2026-12-09T00:00:00.000Z' }]);
    renderPanel();
    userEvent.click(await screen.findByRole('button', { name: 'Reformuler' }));
    await waitFor(() => expect(runAssistantTurn).toHaveBeenCalled());
    expect(vi.mocked(runAssistantTurn).mock.calls[0][0].userText).toBe('Reformule la proposition p1 (Accroche).');
  });

  it('shows an error with a link to the settings without an API key and keeps the user message', async () => {
    renderPanel();
    userEvent.type(await screen.findByRole('textbox', { name: 'Message' }), 'Raccourcis l’accroche');
    userEvent.click(screen.getByRole('button', { name: 'Envoyer' }));

    const error = await screen.findByRole('alert');
    expect(error).toHaveTextContent('Clé API manquante : ajoutez-la dans les Réglages');
    expect(within(error).getByRole('link', { name: 'Réglages' })).toHaveAttribute('href', '/settings');
    expect(screen.getByText('Raccourcis l’accroche')).toBeInTheDocument();
    const stored = (await getActiveConversation('cv1'))!.messages;
    expect(stored.map((m) => m.role)).toEqual(['user', 'error']);
  });

  it('shows the stop-at-limit message', async () => {
    await setSetting('anthropicApiKey', 'sk-test');
    vi.mocked(runAssistantTurn).mockResolvedValue({ text: '', proposals: [], stoppedAtLimit: true });
    renderPanel();
    userEvent.type(await screen.findByRole('textbox', { name: 'Message' }), 'Fais tout{enter}');
    expect(
      await screen.findByText("J'ai atteint la limite de 8 actions pour ce message ; dis-moi si je continue."),
    ).toBeInTheDocument();
  });

  it('says when no offer is linked', async () => {
    renderPanel();
    expect(
      await screen.findByText('Aucune offre liée : je peux réécrire et ajouter des faits, mais pas adapter à une offre.'),
    ).toBeInTheDocument();
  });

  it('starts a new conversation once confirmed', async () => {
    await appendMessages('cv1', [{ id: 'm1', role: 'user', text: 'Ancien message', createdAt: '2026-12-01T00:00:00.000Z' }]);
    renderPanel();
    expect(await screen.findByText('Ancien message')).toBeInTheDocument();

    userEvent.click(screen.getByRole('button', { name: 'Nouvelle discussion' }));
    userEvent.click(await screen.findByRole('button', { name: 'Commencer' }));

    await waitFor(() => expect(screen.queryByText('Ancien message')).not.toBeInTheDocument());
    expect((await getActiveConversation('cv1'))!.messages).toEqual([]);
  });
});
