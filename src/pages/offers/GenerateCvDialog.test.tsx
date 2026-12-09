import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runGeneration, type GenerationInput } from 'core/assistant/generate';
import { ExtractionError } from 'core/ats/extract';
import type { AtsCriterion } from 'core/model';
import type { CvPatch } from 'core/patch';
import { db } from 'db/db';
import { useOffer } from 'db/hooks';
import { ensureSeeded, getActiveConversation, getCv, getLibrary, saveCv, saveOffer } from 'db/repository';
import OfferEditor from 'pages/offers/OfferEditor';

vi.mock('core/assistant/generate', async (importOriginal) => ({
  ...(await importOriginal<typeof import('core/assistant/generate')>()),
  runGeneration: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const criteria: AtsCriterion[] = [{ id: 'c1', label: 'React', synonyms: [], category: 'hardSkill', importance: 'required' }];

const patch = (): CvPatch => ({
  kind: 'cv-factory-patch',
  schemaVersion: 1,
  createdAt: '2026-12-09T10:00:00.000Z',
  offerId: 'o1',
  note: 'Accroche recentrée sur React.',
  base: { exportedAt: '2026-12-09T10:00:00.000Z', variantHashes: {} },
  headlineVariants: [{ id: 'ats-h', name: 'Ciblée', content: { fr: { title: 'Développeur React' }, en: { title: 'React developer' } } }],
  entryVariants: [],
  cvs: [
    {
      id: 'ats-cv',
      name: 'CV Dev React',
      lang: 'fr',
      theme: 'default',
      template: 'modern',
      showPhoto: false,
      headlineVariantId: 'ats-h',
      offerId: 'o1',
      sections: [],
      updatedAt: '2026-12-09T10:00:00.000Z',
    },
  ],
});

function Harness({ apiKey }: { apiKey: string }) {
  const offer = useOffer('o1');
  return offer ? <OfferEditor offer={offer} apiKey={apiKey} model="claude-opus-5-5" /> : null;
}

const renderEditor = (apiKey = 'sk-test') =>
  render(
    <MemoryRouter initialEntries={['/offers']}>
      <Routes>
        <Route path="/offers" element={<Harness apiKey={apiKey} />} />
        <Route path="/cv/:id" element={<p>Page du CV</p>} />
      </Routes>
    </MemoryRouter>,
  );

const GENERATE = "Générer un CV pour l'offre";

/** Clicks the generate button and confirms. */
async function startGeneration() {
  userEvent.click(await screen.findByRole('button', { name: GENERATE }));
  const confirm = within(await screen.findByRole('alertdialog'));
  expect(confirm.getByText('Générer un CV ?')).toBeInTheDocument();
  expect(confirm.getByText("Jusqu'à 8 appels au modèle claude-opus-5-5 (3 tours de score au plus).")).toBeInTheDocument();
  userEvent.click(confirm.getByRole('button', { name: 'Générer' }));
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(async () => {
  await db.delete();
  await db.open();
  await ensureSeeded();
  await saveOffer({ id: 'o1', title: 'Dev React', rawText: 'Nous cherchons un développeur React.', lang: 'fr', criteria });
});

afterEach(() => {
  vi.mocked(runGeneration).mockReset();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
});

describe('GenerateCvDialog', () => {
  it('shows the progress of the generation', async () => {
    const pending = deferred<CvPatch>();
    vi.mocked(runGeneration).mockImplementation(async (input: GenerationInput) => {
      input.onProgress?.({ step: 'reading' });
      input.onProgress?.({ step: 'round', round: 1, score: 68, words: 540 });
      input.onProgress?.({ step: 'finalizing' });
      return pending.promise;
    });
    renderEditor();
    await startGeneration();
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText('Lecture de la bibliothèque…')).toBeInTheDocument();
    expect(dialog.getByText('Tour 1/3 : score 68, 540 mots')).toBeInTheDocument();
    expect(dialog.getByText('Finalisation…')).toBeInTheDocument();
    const input = vi.mocked(runGeneration).mock.calls[0][0];
    expect(input).toMatchObject({ apiKey: 'sk-test', model: 'claude-opus-5-5', offer: { id: 'o1' } });
    expect(input.rules.length).toBeGreaterThan(0);
    expect(input.library.entries.length).toBeGreaterThan(0);
  });

  it('Escape during the generation neither cancels nor closes; the close cross is hidden', async () => {
    const pending = deferred<CvPatch>();
    let signal: AbortSignal | undefined;
    vi.mocked(runGeneration).mockImplementation(async (input: GenerationInput) => {
      signal = input.signal;
      input.onProgress?.({ step: 'reading' });
      return pending.promise;
    });
    renderEditor();
    await startGeneration();
    const dialog = within(await screen.findByRole('dialog'));
    await dialog.findByText('Lecture de la bibliothèque…');
    userEvent.keyboard('{Escape}');
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(signal?.aborted).toBe(false);
    expect(dialog.queryByRole('button', { name: 'Fermer' })).not.toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Annuler' })).toBeInTheDocument();
  });

  it('cancels: aborts the signal, closes and writes nothing', async () => {
    const pending = deferred<CvPatch>();
    let signal: AbortSignal | undefined;
    vi.mocked(runGeneration).mockImplementation(async (input: GenerationInput) => {
      signal = input.signal;
      input.onProgress?.({ step: 'reading' });
      return pending.promise;
    });
    renderEditor();
    await startGeneration();
    const dialog = within(await screen.findByRole('dialog'));
    await dialog.findByText('Lecture de la bibliothèque…');
    userEvent.click(dialog.getByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(signal?.aborted).toBe(true);
    pending.reject(new ExtractionError('network', 'Annulé'));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await db.cvs.count()).toBe(1);
    expect(await db.conversations.count()).toBe(0);
  });

  it('reviews the patch, applies it with the note and opens the new CV', async () => {
    vi.mocked(runGeneration).mockResolvedValue(patch());
    renderEditor();
    await startGeneration();
    const review = within(await screen.findByRole('dialog', { name: 'Revue du patch' }));
    expect(review.getByText('Accroche recentrée sur React.')).toBeInTheDocument();
    expect(review.getByText('CV Dev React')).toBeInTheDocument();
    userEvent.click(review.getByRole('button', { name: 'Appliquer' }));
    expect(await screen.findByText('Page du CV')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('CV créé');
    expect((await getCv('ats-cv'))!.offerId).toBe('o1');
    const conversation = (await getActiveConversation('ats-cv'))!;
    expect(conversation.messages[0]).toMatchObject({ role: 'assistant', text: 'Accroche recentrée sur React.' });
  });

  it('shows the error and writes nothing when the generation fails', async () => {
    vi.mocked(runGeneration).mockRejectedValue(new ExtractionError('auth'));
    renderEditor();
    await startGeneration();
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByRole('alert')).toHaveTextContent('Clé API refusée');
    expect(await db.cvs.count()).toBe(1);
    expect(await db.conversations.count()).toBe(0);
    // The footer button (the dialog's corner close button shares the name).
    userEvent.click(dialog.getAllByRole('button', { name: 'Fermer' })[0]);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keeps the review on an apply error and lets Kevin retry', async () => {
    vi.mocked(runGeneration).mockResolvedValue(patch());
    renderEditor();
    await startGeneration();
    const review = within(await screen.findByRole('dialog', { name: 'Revue du patch' }));
    // A CV with the same id appeared after the review opened.
    await saveCv({ ...patch().cvs[0], name: 'Concurrent' });
    userEvent.click(review.getByRole('button', { name: 'Appliquer' }));
    expect(await review.findByRole('alert')).toHaveTextContent(
      "Échec de l'application : Identifiant déjà existant (CV) : ats-cv",
    );
    expect(screen.getByRole('dialog', { name: 'Revue du patch' })).toBeInTheDocument();
    expect(review.getByRole('button', { name: 'Télécharger le patch' })).toBeInTheDocument();
    expect((await getCv('ats-cv'))!.name).toBe('Concurrent');
    expect((await getLibrary()).profile.headlines.some((h) => h.id === 'ats-h')).toBe(false);
    expect(await db.conversations.count()).toBe(0);
    expect(toast.success).not.toHaveBeenCalled();

    await db.cvs.delete('ats-cv');
    userEvent.click(review.getByRole('button', { name: 'Appliquer' }));
    expect(await screen.findByText('Page du CV')).toBeInTheDocument();
    expect((await getCv('ats-cv'))!.name).toBe('CV Dev React');
    expect(toast.success).toHaveBeenCalledWith('CV créé');
  });

  it('validates against the data as it is after the generation', async () => {
    vi.mocked(runGeneration).mockImplementation(async () => {
      // Kevin created a CV with the same id while the model was working.
      await saveCv({ ...patch().cvs[0], name: 'Concurrent' });
      return patch();
    });
    renderEditor();
    await startGeneration();
    const review = within(await screen.findByRole('dialog', { name: 'Revue du patch' }));
    expect(await review.findByRole('alert')).toHaveTextContent('Identifiant déjà existant (CV) : ats-cv');
    expect(review.getByRole('button', { name: 'Appliquer' })).toBeDisabled();
    expect(review.getByRole('button', { name: 'Télécharger le patch' })).toBeEnabled();
  });

  it('downloads the patch as JSON named after the day and the offer', async () => {
    let blob: Blob | undefined;
    let fileName = '';
    const createObjectURL = vi.fn((b: Blob) => {
      blob = b;
      return 'blob:patch';
    });
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      fileName = this.download;
    });
    vi.mocked(runGeneration).mockResolvedValue(patch());
    renderEditor();
    await startGeneration();
    const review = within(await screen.findByRole('dialog', { name: 'Revue du patch' }));
    userEvent.click(review.getByRole('button', { name: 'Télécharger le patch' }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(fileName).toMatch(/^\d{4}-\d{2}-\d{2}-dev-react\.json$/);
    expect(JSON.parse(await blob!.text())).toEqual(patch());
    click.mockRestore();
    vi.unstubAllGlobals();
  });

  it('asks before discarding the generated CV', async () => {
    vi.mocked(runGeneration).mockResolvedValue(patch());
    renderEditor();
    await startGeneration();
    const review = within(await screen.findByRole('dialog', { name: 'Revue du patch' }));
    userEvent.click(review.getByRole('button', { name: 'Annuler' }));
    let confirm = within(await screen.findByRole('alertdialog'));
    expect(confirm.getByText('Abandonner ce CV généré ?')).toBeInTheDocument();
    expect(confirm.getByText('Le CV généré sera perdu.')).toBeInTheDocument();
    userEvent.click(confirm.getByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(screen.getByRole('dialog', { name: 'Revue du patch' })).toBeInTheDocument();

    userEvent.click(screen.getAllByRole('button', { name: 'Annuler' })[0]);
    confirm = within(await screen.findByRole('alertdialog'));
    userEvent.click(confirm.getByRole('button', { name: 'Abandonner' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Revue du patch' })).not.toBeInTheDocument());
    expect(await getCv('ats-cv')).toBeUndefined();
    expect(await db.conversations.count()).toBe(0);
  });

  it('is unavailable without an api key', async () => {
    renderEditor('');
    const button = await screen.findByRole('button', { name: GENERATE });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAccessibleDescription('Ajoutez une clé API dans les Réglages');
    userEvent.click(button);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(runGeneration).not.toHaveBeenCalled();
  });

  it('is unavailable without criteria', async () => {
    await db.offers.update('o1', { criteria: [] });
    renderEditor();
    await waitFor(() => expect(screen.getByRole('button', { name: GENERATE })).toHaveAccessibleDescription('Extrayez d\'abord les critères'));
    const button = screen.getByRole('button', { name: GENERATE });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    userEvent.click(button);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
