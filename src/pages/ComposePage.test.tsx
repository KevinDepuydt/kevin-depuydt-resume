import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cv, Entry } from 'core/model';
import { db } from 'db/db';
import { saveCv, saveEntry, saveProfile } from 'db/repository';
import ComposePage from 'pages/ComposePage';

const skill = (id: string, fr: string, en: string): Entry => ({
  id,
  kind: 'skill',
  facts: {},
  variants: [{ id: `${id}-v`, name: 'par défaut', content: { fr: { label: fr }, en: { label: en } } }],
});

const cv: Cv = {
  id: 'cv1',
  name: 'Mon CV',
  lang: 'fr',
  theme: 'default',
  template: 'two-columns',
  showPhoto: false,
  headlineVariantId: 'h1',
  sections: [{ kind: 'skill', items: [{ entryId: 's1', variantId: 's1-v' }] }],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function renderPage(path = '/cv/cv1') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/cv/:id" element={<ComposePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() }));
  await db.delete();
  await db.open();
  await saveProfile({
    name: 'Kevin Depuydt',
    contact: { email: 'me@example.com', phone: '', linkedin: '', github: '' },
    headlines: [
      { id: 'h1', name: 'par défaut', content: { fr: { title: 'Développeur', introduction: 'Intro' }, en: {} } },
    ],
  });
  await saveEntry(skill('s1', 'TypeScript', 'TypeScript'));
  await saveEntry(skill('s2', 'Réseaux', 'Networks'));
  await saveCv(cv);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ComposePage', () => {
  it('checking an entry adds it to the preview', async () => {
    renderPage();
    const preview = await screen.findByRole('region', { name: 'Aperçu' });
    expect(await within(preview).findByText('TypeScript')).toBeInTheDocument();
    expect(within(preview).queryByText('Réseaux')).not.toBeInTheDocument();

    userEvent.click(screen.getByRole('checkbox', { name: 'Réseaux' }));

    expect(await within(preview).findByText('Réseaux')).toBeInTheDocument();
    await waitFor(async () =>
      expect((await db.cvs.get('cv1'))!.sections[0].items.map((i) => i.entryId)).toEqual(['s1', 's2']),
    );
  });

  it('renaming then checking an entry keeps both changes', async () => {
    renderPage();
    const preview = await screen.findByRole('region', { name: 'Aperçu' });
    await within(preview).findByText('TypeScript');
    const name = await screen.findByRole('textbox', { name: 'Nom' });
    userEvent.clear(name);
    userEvent.type(name, 'CV renommé');
    userEvent.click(screen.getByRole('checkbox', { name: 'Réseaux' }));

    await waitFor(async () => {
      const stored = (await db.cvs.get('cv1'))!;
      expect(stored.name).toBe('CV renommé');
      expect(stored.sections[0].items.map((i) => i.entryId)).toEqual(['s1', 's2']);
    });
  });

  it('shows a not-found message for an unknown cv', async () => {
    renderPage('/cv/nope');
    expect(await screen.findByText('CV introuvable')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Retour à la liste' })).toHaveAttribute('href', '/');
  });

  it('lists missing translations', async () => {
    await saveCv({ ...cv, lang: 'en' });
    renderPage();
    const list = await screen.findByRole('list', { name: 'Traductions manquantes' });
    expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(0);
  });
});
