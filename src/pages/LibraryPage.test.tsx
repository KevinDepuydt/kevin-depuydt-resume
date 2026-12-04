import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Entry } from 'core/model';
import { db } from 'db/db';
import { saveEntry, saveProfile } from 'db/repository';
import LibraryPage from 'pages/LibraryPage';

const skill = (id: string, label: string): Entry => ({
  id,
  kind: 'skill',
  facts: {},
  variants: [{ id: `${id}-v`, name: 'par défaut', content: { fr: { label }, en: { label } } }],
});

const experience = (id: string, company: string, title: string): Entry => ({
  id,
  kind: 'experience',
  facts: { company },
  variants: [{ id: `${id}-v`, name: 'par défaut', content: { fr: { title }, en: { title: '' } } }],
});

beforeEach(async () => {
  await db.delete();
  await db.open();
  await saveProfile({
    name: 'Kevin',
    contact: { email: '', phone: '', linkedin: '', github: '' },
    headlines: [
      { id: 'h1', name: 'dev', content: { fr: { title: 'Dev' }, en: { title: 'Dev' } } },
      { id: 'h2', name: 'lead', content: { fr: { title: 'Lead' }, en: { title: 'Lead' } } },
    ],
  });
  await saveEntry(skill('s1', 'React'));
  await saveEntry(skill('s2', 'Docker'));
});

describe('LibraryPage', () => {
  it('shows a count per kind tab', async () => {
    render(<LibraryPage />);
    expect(await screen.findByRole('tab', { name: 'Compétences' })).toHaveTextContent('2');
    expect(screen.getByRole('tab', { name: 'Expériences' })).toHaveTextContent('0');
  });

  it('filters the entry list by text', async () => {
    render(<LibraryPage />);
    userEvent.click(await screen.findByRole('tab', { name: 'Compétences' }));
    const list = await screen.findByRole('list', { name: 'Entrées' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    userEvent.type(screen.getByLabelText('Filtrer'), 'dock');
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).getByText('Docker')).toBeInTheDocument();
  });

  it('shows the job title under the company and filters on it', async () => {
    await saveEntry(experience('e1', 'Acme', 'Développeur front'));
    await saveEntry(experience('e2', 'Acme', 'Tech lead'));
    render(<LibraryPage />);
    userEvent.click(await screen.findByRole('tab', { name: 'Expériences' }));
    const list = await screen.findByRole('list', { name: 'Entrées' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByText('Développeur front')).toBeInTheDocument();
    expect(within(list).getByText('Tech lead')).toBeInTheDocument();
    userEvent.type(screen.getByLabelText('Filtrer'), 'lead');
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).getByText('Tech lead')).toBeInTheDocument();
  });

  it('adds an entry and selects it', async () => {
    render(<LibraryPage />);
    userEvent.click(await screen.findByRole('tab', { name: 'Compétences' }));
    userEvent.click(await screen.findByRole('button', { name: 'Ajouter une entrée' }));
    await waitFor(async () => expect(await db.entries.count()).toBe(3));
    const list = await screen.findByRole('list', { name: 'Entrées' });
    await waitFor(() => expect(within(list).getByText('Sans titre').closest('button')).toHaveAttribute('aria-current', 'true'));
  });

  it('asks for confirmation before deleting a headline', async () => {
    render(<LibraryPage />);
    userEvent.click(await screen.findByRole('button', { name: 'Supprimer la variante' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    expect(dialog.getByText("Supprimer l'accroche « dev » ?")).toBeInTheDocument();
    userEvent.click(dialog.getByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect((await db.profile.toArray())[0].headlines).toHaveLength(2);

    userEvent.click(screen.getByRole('button', { name: 'Supprimer la variante' }));
    userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }));
    await waitFor(async () => expect((await db.profile.toArray())[0].headlines).toHaveLength(1));
  });
});
