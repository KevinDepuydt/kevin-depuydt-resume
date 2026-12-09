import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLiveQuery } from 'dexie-react-hooks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Entry } from 'core/model';
import { db } from 'db/db';
import EntryEditor from 'pages/library/EntryEditor';
import { DOSSIER_TEMPLATE } from 'pages/library/fields';
import { saveCv, saveEntry } from 'db/repository';

function Harness({ id }: { id: string }) {
  const entry = useLiveQuery(() => db.entries.get(id), [id]);
  return entry ? <EntryEditor entry={entry} /> : null;
}

const skill = (content: Entry['variants'][number]['content']): Entry => ({
  id: 'e1',
  kind: 'skill',
  facts: {},
  variants: [{ id: 'v1', name: 'par défaut', content }],
});

beforeEach(async () => {
  await db.delete();
  await db.open();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('EntryEditor', () => {
  it('adds a variant by duplicating the current one', async () => {
    await saveEntry(skill({ fr: { label: 'Réseaux' }, en: { label: 'Networks' } }));
    render(<Harness id="e1" />);
    userEvent.click(await screen.findByRole('button', { name: 'Dupliquer la variante' }));
    await waitFor(async () => expect((await db.entries.get('e1'))!.variants).toHaveLength(2));
    const [, copy] = (await db.entries.get('e1'))!.variants;
    expect(copy.name).toBe('par défaut (copie)');
    expect(copy.id).not.toBe('v1');
    expect(copy.content).toEqual({ fr: { label: 'Réseaux' }, en: { label: 'Networks' } });
    expect(await screen.findByLabelText('Nom de la variante')).toHaveValue('par défaut (copie)');
  });

  it('shows missing translation badge', async () => {
    await saveEntry(skill({ fr: { label: 'Réseaux' }, en: {} }));
    render(<Harness id="e1" />);
    expect(await screen.findByText('Traduction manquante')).toBeInTheDocument();
    userEvent.type(screen.getByLabelText('Libellé EN'), 'Networks');
    userEvent.tab();
    await waitFor(() => expect(screen.queryByText('Traduction manquante')).not.toBeInTheDocument());
  });

  it('cannot delete the last variant', async () => {
    await saveEntry(skill({ fr: { label: 'a' }, en: { label: 'b' } }));
    render(<Harness id="e1" />);
    expect(await screen.findByRole('button', { name: 'Supprimer la variante' })).toBeDisabled();
  });

  it('edits the dossier of an experience', async () => {
    await saveEntry({ ...skill({ fr: {}, en: {} }), kind: 'experience' });
    render(<Harness id="e1" />);
    const field = await screen.findByLabelText('Dossier (non imprimé)');
    expect(field).toHaveAttribute('placeholder', DOSSIER_TEMPLATE);
    userEvent.type(field, 'Mon dossier');
    userEvent.tab();
    await waitFor(async () => expect((await db.entries.get('e1'))!.dossier).toBe('Mon dossier'));
  });

  it('hides the dossier for skills', async () => {
    await saveEntry(skill({ fr: {}, en: {} }));
    render(<Harness id="e1" />);
    await screen.findByLabelText('Libellé FR');
    expect(screen.queryByLabelText('Dossier (non imprimé)')).not.toBeInTheDocument();
  });

  describe('deleting a variant', () => {
    const twoVariants = (): Entry => ({
      ...skill({ fr: { label: 'a' }, en: { label: 'b' } }),
      variants: [
        { id: 'v1', name: 'par défaut', content: { fr: { label: 'a' }, en: { label: 'b' } } },
        { id: 'v2', name: 'autre', content: { fr: {}, en: {} } },
      ],
    });

    it('keeps the variant when the dialog is cancelled', async () => {
      await saveEntry(twoVariants());
      render(<Harness id="e1" />);
      userEvent.click(await screen.findByRole('button', { name: 'Supprimer la variante' }));
      const dialog = within(await screen.findByRole('alertdialog'));
      expect(dialog.getByText('Supprimer la variante « par défaut » ?')).toBeInTheDocument();
      userEvent.click(dialog.getByRole('button', { name: 'Annuler' }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect((await db.entries.get('e1'))!.variants).toHaveLength(2);
    });

    it('deletes the variant when confirmed', async () => {
      await saveEntry(twoVariants());
      render(<Harness id="e1" />);
      userEvent.click(await screen.findByRole('button', { name: 'Supprimer la variante' }));
      userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }));
      await waitFor(async () => expect((await db.entries.get('e1'))!.variants.map((v) => v.id)).toEqual(['v2']));
    });
  });

  it('shows the CV a dedicated variant belongs to', async () => {
    await saveCv({
      id: 'cv1', name: 'CV Kafka', lang: 'fr', theme: 'default', template: 'modern', showPhoto: false,
      headlineVariantId: 'h1', sections: [], updatedAt: '2026-01-01T00:00:00.000Z',
    });
    await saveEntry({
      ...skill({ fr: { label: 'a' }, en: { label: 'b' } }),
      variants: [
        { id: 'v1', name: 'par défaut', content: { fr: { label: 'a' }, en: { label: 'b' } } },
        { id: 'v2', name: 'dédiée', cvId: 'cv1', content: { fr: { label: 'a' }, en: { label: 'b' } } },
        { id: 'v3', name: 'orpheline', cvId: 'gone', content: { fr: { label: 'a' }, en: { label: 'b' } } },
      ],
    });
    render(<Harness id="e1" />);
    expect(await screen.findByText('CV : CV Kafka')).toBeInTheDocument();
    expect(screen.getByText('CV supprimé')).toBeInTheDocument();
    expect(screen.getAllByText(/^CV/)).toHaveLength(2);
  });
});

