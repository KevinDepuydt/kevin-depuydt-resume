import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useMemo } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cv, JobOffer, Library, TextFields } from 'core/model';
import { fingerprintsFor, type Proposal } from 'core/assistant/proposal';
import { runAssistantTurn } from 'core/assistant/engine';
import { runEvaluation, type EvaluationResult } from 'core/assistant/evaluate';
import { ExtractionError } from 'core/ats/extract';
import { db } from 'db/db';
import { toast } from 'sonner';
import { appendMessages, getActiveConversation, saveCv, saveEntry, saveProfile, setSetting } from 'db/repository';
import AssistantPanel from 'pages/assistant/AssistantPanel';
import useEvaluation from 'pages/assistant/useEvaluation';

vi.mock('core/assistant/engine');
vi.mock('core/assistant/evaluate', async (orig) => ({
  ...(await orig<typeof import('core/assistant/evaluate')>()),
  runEvaluation: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('db/repository', async (orig) => {
  const actual = await orig<typeof import('db/repository')>();
  return { ...actual, appendMessages: vi.fn(actual.appendMessages) };
});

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

const offer: JobOffer = {
  id: 'o1',
  title: 'Développeur',
  rawText: 'Nous cherchons un développeur React.',
  lang: 'fr',
  criteria: [{ id: 'c1', label: 'React', synonyms: [], category: 'hardSkill', importance: 'required' }],
};

const evaluation: EvaluationResult = {
  n: 5,
  total: 5,
  mean: 58.8,
  stdDev: 3.7,
  min: 55,
  max: 64,
  unstable: false,
  criteria: [{ label: 'React', proved: 4, mentioned: 1, absent: 0 }],
  signals: [],
  improvements: [{ text: 'Chiffrer les résultats', count: 3 }],
  evaluatedAt: '2026-12-09T10:00:00.000Z',
};

/** The panel with its evaluation handle, as ComposePage wires it. */
function Harness({ lib, linked }: { lib: Library; linked: JobOffer | null }) {
  const state = useMemo(() => ({ library: lib, cvs: [cv] }), [lib]);
  const handle = useEvaluation(cv, state, linked ?? undefined);
  return (
    <>
      <AssistantPanel cv={cv} library={lib} cvs={[cv]} offer={linked} evaluation={handle} />
      {handle.confirmDialog}
    </>
  );
}

function renderPanel(lib: Library = library, linked: JobOffer | null = null) {
  return render(
    <MemoryRouter>
      <Harness lib={lib} linked={linked} />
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

  it('sends the edited dossier text with a rephrasing request', async () => {
    await setSetting('anthropicApiKey', 'sk-test');
    const withExp: Library = {
      ...library,
      entries: [
        {
          id: 'exp-0',
          kind: 'experience',
          facts: { company: 'Acme' },
          dossier: '## Contexte\nA\n',
          variants: [{ id: 'v0', name: 'v0', content: loc({ title: 'Dev', description: 'Travail' }, { title: 'Dev', description: 'Work' }) }],
        },
      ],
    };
    await saveEntry(withExp.entries[0]);
    const body: Proposal['body'] = {
      type: 'group',
      parts: [
        { type: 'entryVariant', entryId: 'exp-0', content: loc({ title: 'Dev', description: 'Kafka' }, { title: 'Dev', description: 'Kafka' }) },
        { type: 'dossier', entryId: 'exp-0', section: 'Projets', text: 'Texte initial' },
      ],
    };
    const grouped: Proposal = {
      ...proposal,
      id: 'p2',
      usesChatFacts: true,
      body,
      fingerprints: fingerprintsFor(body, cv, { library: withExp, cvs: [cv] }),
    };
    await appendMessages('cv1', [{ id: 'm2', role: 'proposal', proposal: grouped, status: 'pending', createdAt: '2026-12-09T00:00:00.000Z' }]);
    renderPanel(withExp);
    const dossier = await screen.findByRole('textbox', { name: 'Dossier · Projets' });
    userEvent.clear(dossier);
    userEvent.type(dossier, 'Texte corrigé');
    userEvent.click(screen.getByRole('button', { name: 'Reformuler' }));
    await waitFor(() => expect(runAssistantTurn).toHaveBeenCalled());
    expect(vi.mocked(runAssistantTurn).mock.calls[0][0].userText).toBe(
      'Reformule la proposition p2 (Expérience · Dev — Acme).\nTexte du dossier modifié : Texte corrigé',
    );
  });

  it('keeps the streamed text and proposals when the turn fails', async () => {
    await setSetting('anthropicApiKey', 'sk-test');
    vi.mocked(runAssistantTurn).mockImplementation(async (input) => {
      input.onText('Je commence.');
      input.onProposal(proposal);
      throw new ExtractionError('network');
    });
    renderPanel();
    userEvent.type(await screen.findByRole('textbox', { name: 'Message' }), 'Raccourcis l’accroche{enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent('Réseau indisponible');
    expect(screen.getByText('Accroche plus courte')).toBeInTheDocument();
    expect(screen.getByText('Je commence.')).toBeInTheDocument();
    const stored = (await getActiveConversation('cv1'))!.messages;
    expect(stored.map((m) => m.role)).toEqual(['user', 'assistant', 'proposal', 'error']);
    expect(stored[2]).toMatchObject({ status: 'pending', proposal: { id: 'p1' } });
  });

  it('shows a toast and restores the draft when the conversation cannot be stored', async () => {
    await setSetting('anthropicApiKey', 'sk-test');
    vi.mocked(appendMessages).mockRejectedValueOnce(new Error('QuotaExceededError'));
    renderPanel();
    userEvent.type(await screen.findByRole('textbox', { name: 'Message' }), 'Bonjour{enter}');

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Échec de l'enregistrement de la discussion"));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('Bonjour'));
    expect(runAssistantTurn).not.toHaveBeenCalled();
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

  it('« Évaluer » is unavailable without an offer', async () => {
    renderPanel();
    const button = await screen.findByRole('button', { name: 'Évaluer' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAccessibleDescription('Liez une offre pour évaluer');
  });

  it('« Évaluer » asks for confirmation, then shows the evaluation card', async () => {
    await setSetting('anthropicApiKey', 'sk-test');
    await setSetting('anthropicModel', 'claude-test');
    let finish: (result: EvaluationResult) => void = () => {};
    vi.mocked(runEvaluation).mockImplementation(
      (opts) =>
        new Promise((resolve) => {
          opts.onProgress?.(3, 5);
          finish = resolve;
        }),
    );
    renderPanel(library, offer);
    userEvent.click(await screen.findByRole('button', { name: 'Évaluer' }));

    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent("Lancer l'évaluation ?");
    expect(dialog).toHaveTextContent("6 appels au modèle claude-test (5 recruteurs + synthèse ; jusqu'à 11 si des réponses sont à relancer).");
    expect(runEvaluation).not.toHaveBeenCalled();
    userEvent.click(within(dialog).getByRole('button', { name: 'Lancer' }));

    expect(await screen.findByText('Évaluation : 3/5 recruteurs…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Évaluer' })).toHaveAccessibleDescription('Évaluation en cours');
    expect(vi.mocked(runEvaluation).mock.calls[0][0]).toMatchObject({ apiKey: 'sk-test', model: 'claude-test', offer, cv });
    finish(evaluation);

    expect(await screen.findByText('Recruteurs (n = 5) : moyenne 58,8 · écart-type 3,7 · min 55 · max 64')).toBeInTheDocument();
    expect(screen.queryByText(/Évaluation : \d\/5/)).not.toBeInTheDocument();
    const stored = (await getActiveConversation('cv1'))!.messages;
    expect(stored).toMatchObject([{ role: 'evaluation', result: evaluation }]);
  });

  it('does nothing when the evaluation is cancelled', async () => {
    await setSetting('anthropicApiKey', 'sk-test');
    renderPanel(library, offer);
    userEvent.click(await screen.findByRole('button', { name: 'Évaluer' }));
    userEvent.click(await screen.findByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(runEvaluation).not.toHaveBeenCalled();
  });

  it('stores an evaluation error as an error message', async () => {
    await setSetting('anthropicApiKey', 'sk-test');
    vi.mocked(runEvaluation).mockRejectedValue(new ExtractionError('auth'));
    renderPanel(library, offer);
    userEvent.click(await screen.findByRole('button', { name: 'Évaluer' }));
    userEvent.click(await screen.findByRole('button', { name: 'Lancer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Clé API refusée');
    expect(toast.error).toHaveBeenCalledWith('Clé API refusée');
    const stored = (await getActiveConversation('cv1'))!.messages;
    expect(stored.map((m) => m.role)).toEqual(['error']);
  });

  it('without an API key: a toast, no confirmation, no run, nothing stored', async () => {
    renderPanel(library, offer);
    userEvent.click(await screen.findByRole('button', { name: 'Évaluer' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Clé API manquante : ajoutez-la dans les Réglages'));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(runEvaluation).not.toHaveBeenCalled();
    expect(await getActiveConversation('cv1')).toBeUndefined();
  });

  it('keeps a running evaluation across a remount and refuses a second one', async () => {
    await setSetting('anthropicApiKey', 'sk-test');
    let finish: (result: EvaluationResult) => void = () => {};
    vi.mocked(runEvaluation).mockImplementation(
      (opts) =>
        new Promise((resolve) => {
          opts.onProgress?.(2, 5);
          finish = resolve;
        }),
    );
    const first = renderPanel(library, offer);
    userEvent.click(await screen.findByRole('button', { name: 'Évaluer' }));
    userEvent.click(await screen.findByRole('button', { name: 'Lancer' }));
    expect(await screen.findByText('Évaluation : 2/5 recruteurs…')).toBeInTheDocument();
    first.unmount();

    renderPanel(library, offer);
    expect(await screen.findByText('Évaluation : 2/5 recruteurs…')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Évaluer' });
    expect(button).toHaveAccessibleDescription('Évaluation en cours');
    userEvent.click(button);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(runEvaluation).toHaveBeenCalledTimes(1);

    finish(evaluation);
    expect(await screen.findByText(/Recruteurs \(n = 5\)/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Évaluer' })).not.toHaveAttribute('aria-disabled');
  });

  it('shows the engine suggestion with a « Lancer l’évaluation » button', async () => {
    await setSetting('anthropicApiKey', 'sk-test');
    vi.mocked(runAssistantTurn).mockImplementation(async (input) => {
      input.onText('Le CV est prêt.');
      input.onEvaluationSuggested?.();
      return { text: 'Le CV est prêt.', proposals: [], stoppedAtLimit: false };
    });
    vi.mocked(runEvaluation).mockResolvedValue(evaluation);
    renderPanel(library, offer);
    userEvent.type(await screen.findByRole('textbox', { name: 'Message' }), 'On évalue ?{enter}');

    expect(await screen.findByText("L'assistant propose une évaluation par les recruteurs.")).toBeInTheDocument();
    const stored = (await getActiveConversation('cv1'))!.messages;
    expect(stored.map((m) => m.role)).toEqual(['user', 'assistant', 'evaluationSuggestion']);

    userEvent.click(screen.getByRole('button', { name: "Lancer l'évaluation" }));
    userEvent.click(await screen.findByRole('button', { name: 'Lancer' }));
    expect(await screen.findByText(/Recruteurs \(n = 5\)/)).toBeInTheDocument();
  });
});
