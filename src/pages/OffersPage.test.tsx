import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from 'db/db';
import { saveOffer, setSetting } from 'db/repository';
import OffersPage from 'pages/OffersPage';

const renderPage = () =>
  render(
    <MemoryRouter>
      <OffersPage />
    </MemoryRouter>,
  );

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('OffersPage', () => {
  it('shows an empty state when there are no offers', async () => {
    renderPage();
    expect(await screen.findByText('Aucune offre')).toBeInTheDocument();
  });

  it('creates an offer from the dialog and selects it', async () => {
    await saveOffer({ id: 'o1', title: 'Ancienne', rawText: 'texte' });
    renderPage();
    userEvent.click(await screen.findByRole('button', { name: 'Nouvelle offre' }));
    const form = within(await screen.findByRole('form', { name: 'Nouvelle offre' }));
    userEvent.type(form.getByLabelText('Titre'), 'Dev React');
    userEvent.type(form.getByLabelText('Entreprise'), 'Acme');
    userEvent.type(form.getByLabelText("Texte de l'offre"), 'Nous cherchons un dev.');
    userEvent.click(form.getByRole('button', { name: "Créer l'offre" }));
    await waitFor(async () => expect(await db.offers.count()).toBe(2));
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Nouvelle offre' })).not.toBeInTheDocument());
    const list = screen.getByRole('list', { name: 'Offres' });
    expect(within(list).getByText('Dev React').closest('button')).toHaveAttribute('aria-current', 'true');
    expect(screen.getByDisplayValue('Dev React')).toBeInTheDocument();
  });

  it('shows an API key prompt linking to settings when no key is set', async () => {
    await saveOffer({ id: 'o1', title: 'Dev', rawText: 'texte' });
    renderPage();
    expect(await screen.findByText(/Ajoutez une clé API Claude/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Réglages' })).toHaveAttribute('href', '/settings');
  });

  it('hides the prompt when a key is set', async () => {
    await saveOffer({ id: 'o1', title: 'Dev', rawText: 'texte' });
    await setSetting('anthropicApiKey', 'sk-test');
    renderPage();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Extraire les critères' })).toBeEnabled());
    expect(screen.queryByText(/Ajoutez une clé API Claude/)).not.toBeInTheDocument();
  });
});
