import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { extractCriteria, ExtractionError } from 'core/ats/extract';
import { db } from 'db/db';
import { useOffer } from 'db/hooks';
import { saveOffer } from 'db/repository';
import OfferEditor from 'pages/offers/OfferEditor';

vi.mock('core/ats/extract', async (importOriginal) => ({
  ...(await importOriginal<typeof import('core/ats/extract')>()),
  extractCriteria: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function Harness({ apiKey }: { apiKey: string }) {
  const offer = useOffer('o1');
  return offer ? (
    <MemoryRouter>
      <OfferEditor offer={offer} apiKey={apiKey} model="claude-opus-5-5" />
    </MemoryRouter>
  ) : null;
}

beforeEach(async () => {
  await db.delete();
  await db.open();
  await saveOffer({ id: 'o1', title: 'Dev React', rawText: 'Nous cherchons un développeur React.' });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.mocked(extractCriteria).mockReset();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
});

describe('OfferEditor', () => {
  it('on extraction error, offer criteria stay undefined and error is shown', async () => {
    vi.mocked(extractCriteria).mockRejectedValue(new ExtractionError('auth'));
    render(<Harness apiKey="sk-test" />);
    userEvent.click(await screen.findByRole('button', { name: 'Extraire les critères' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Clé API refusée');
    expect(toast.error).toHaveBeenCalledWith("Échec de l'extraction");
    const offer = await db.offers.get('o1');
    expect(offer!.criteria).toBeUndefined();
    expect(offer!.extractedAt).toBeUndefined();
  });

  it('saves extracted lang and criteria on the offer', async () => {
    vi.mocked(extractCriteria).mockResolvedValue({
      lang: 'fr',
      criteria: [{ id: 'c1', label: 'React', synonyms: ['ReactJS'], category: 'hardSkill', importance: 'required' }],
    });
    render(<Harness apiKey="sk-test" />);
    userEvent.click(await screen.findByRole('button', { name: 'Extraire les critères' }));
    await waitFor(async () => expect((await db.offers.get('o1'))!.criteria).toHaveLength(1));
    const offer = await db.offers.get('o1');
    expect(offer!.lang).toBe('fr');
    expect(offer!.extractedAt).toEqual(expect.any(String));
    expect(extractCriteria).toHaveBeenCalledWith('Nous cherchons un développeur React.', {
      apiKey: 'sk-test',
      model: 'claude-opus-5-5',
    });
    expect(await screen.findByDisplayValue('React')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Critères extraits');
  });

  it('asks for confirmation before re-extracting and keeps criteria on cancel', async () => {
    await db.offers.update('o1', {
      criteria: [{ id: 'c1', label: 'React', synonyms: [], category: 'hardSkill', importance: 'required' }],
    });
    vi.mocked(extractCriteria).mockResolvedValue({ lang: 'fr', criteria: [] });
    render(<Harness apiKey="sk-test" />);
    userEvent.click(await screen.findByRole('button', { name: 'Ré-extraire' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    expect(dialog.getByText('Ré-extraire les critères ?')).toBeInTheDocument();
    userEvent.click(dialog.getByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(extractCriteria).not.toHaveBeenCalled();
    expect((await db.offers.get('o1'))!.criteria).toHaveLength(1);

    userEvent.click(screen.getByRole('button', { name: 'Ré-extraire' }));
    userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Ré-extraire' }));
    await waitFor(async () => expect((await db.offers.get('o1'))!.criteria).toHaveLength(0));
    expect(extractCriteria).toHaveBeenCalledTimes(1);
  });

  it('disables extraction without an api key and links to settings', async () => {
    render(<Harness apiKey="" />);
    expect(await screen.findByRole('button', { name: 'Extraire les critères' })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Réglages' })).toHaveAttribute('href', '/settings');
  });
});
