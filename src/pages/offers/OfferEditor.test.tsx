import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
});

describe('OfferEditor', () => {
  it('on extraction error, offer criteria stay undefined and error is shown', async () => {
    vi.mocked(extractCriteria).mockRejectedValue(new ExtractionError('auth'));
    render(<Harness apiKey="sk-test" />);
    userEvent.click(await screen.findByRole('button', { name: 'Extraire les critères' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Clé API refusée');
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
  });

  it('disables extraction without an api key and links to settings', async () => {
    render(<Harness apiKey="" />);
    expect(await screen.findByRole('button', { name: 'Extraire les critères' })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Réglages' })).toHaveAttribute('href', '/settings');
  });
});
