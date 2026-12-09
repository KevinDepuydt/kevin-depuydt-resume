import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cv } from 'core/model';
import { db } from 'db/db';
import { listCvs, saveCv, saveProfile } from 'db/repository';
import CvListPage from 'pages/CvListPage';

function buildCv(id: string, name: string, updatedAt: string): Cv {
  return {
    id,
    name,
    lang: 'fr',
    theme: 'default',
    template: 'two-columns',
    showPhoto: false,
    headlineVariantId: 'h',
    sections: [],
    updatedAt,
  };
}

function OpenedCv() {
  const { id } = useParams();
  return <p>CV ouvert {id}</p>;
}

function renderPage() {
  return render(
    <MemoryRouter>
      <Routes>
        <Route index element={<CvListPage />} />
        <Route path="/cv/:id" element={<OpenedCv />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  await db.delete();
  await db.open();
  await saveCv(buildCv('a', 'Ancien', '2026-01-01T10:00:00.000Z'));
  await saveCv(buildCv('b', 'Récent', '2026-06-01T10:00:00.000Z'));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('CvListPage', () => {
  it('lists cvs sorted by updatedAt desc', async () => {
    renderPage();
    const rows = await screen.findAllByRole('listitem');
    expect(within(rows[0]).getByText('Récent')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Ancien')).toBeInTheDocument();
    expect(within(rows[0]).getByRole('link', { name: 'Imprimer' })).toHaveAttribute('href', '/cv/b/print');
  });

  it('duplicate creates "<nom> (copie)"', async () => {
    renderPage();
    const rows = await screen.findAllByRole('listitem');
    userEvent.click(within(rows[0]).getByRole('button', { name: 'Dupliquer' }));
    expect(await screen.findByText('Récent (copie)')).toBeInTheDocument();
    expect((await listCvs()).map((cv) => cv.name)).toContain('Récent (copie)');
  });

  it('delete asks confirmation', async () => {
    renderPage();
    const rows = await screen.findAllByRole('listitem');
    userEvent.click(within(rows[0]).getByRole('button', { name: 'Supprimer' }));
    userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Annuler' }));
    await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(await listCvs()).toHaveLength(2);

    userEvent.click(within(rows[0]).getByRole('button', { name: 'Supprimer' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Supprimer « Récent » ?');
    expect(dialog).toHaveTextContent(
      "Cette action est définitive. Sa discussion avec l'assistant et les variantes créées pour lui (non utilisées ailleurs) seront aussi supprimées.",
    );
    userEvent.click(within(dialog).getByRole('button', { name: 'Supprimer' }));
    await vi.waitFor(async () => expect(await listCvs()).toHaveLength(1));
    await vi.waitFor(() => expect(screen.queryByText('Récent')).not.toBeInTheDocument());
  });

  it('opens the cv when clicking its card title', async () => {
    renderPage();
    userEvent.click(await screen.findByRole('link', { name: 'Récent' }));
    expect(await screen.findByText('CV ouvert b')).toBeInTheDocument();
  });

  it('"Nouveau CV" duplicates the most recent cv and opens it', async () => {
    renderPage();
    userEvent.click(await screen.findByRole('button', { name: 'Nouveau CV' }));
    const created = await vi.waitFor(async () => {
      const cv = (await listCvs()).find((c) => c.name === 'Nouveau CV');
      expect(cv).toBeDefined();
      return cv!;
    });
    expect(await screen.findByText(`CV ouvert ${created.id}`)).toBeInTheDocument();
    const recent = (await listCvs()).find((c) => c.id === 'b')!;
    expect(created.sections).toEqual(recent.sections);
  });

  it('"Nouveau CV" creates a blank cv when none is left', async () => {
    await db.cvs.clear();
    await saveProfile({
      name: 'N',
      contact: { email: '', phone: '', linkedin: '', github: '' },
      headlines: [
        { id: 'h1', name: 'a', content: { fr: {}, en: {} } },
        { id: 'h2', name: 'b', content: { fr: {}, en: {} } },
      ],
    });
    renderPage();
    const button = await screen.findByRole('button', { name: 'Nouveau CV' });
    await vi.waitFor(() => expect(button).toBeEnabled());
    userEvent.click(button);
    const created = await vi.waitFor(async () => {
      const [cv] = await listCvs();
      expect(cv).toBeDefined();
      return cv;
    });
    expect(created).toMatchObject({
      name: 'Nouveau CV',
      lang: 'fr',
      theme: 'default',
      template: 'modern',
      showPhoto: true,
      headlineVariantId: 'h1',
      sections: [],
    });
    expect(await screen.findByText(`CV ouvert ${created.id}`)).toBeInTheDocument();
  });

  it('opens the print view through a router link in a new tab', async () => {
    renderPage();
    const rows = await screen.findAllByRole('listitem');
    const link = within(rows[0]).getByRole('link', { name: 'Imprimer' });
    expect(link).toHaveAttribute('href', expect.stringMatching(/^\/cv\/.+\/print$/));
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener');
  });

  it('shows an alert when deleting fails', async () => {
    vi.spyOn(db.cvs, 'delete').mockRejectedValue(new Error('boom'));
    renderPage();
    const rows = await screen.findAllByRole('listitem');
    userEvent.click(within(rows[0]).getByRole('button', { name: 'Supprimer' }));
    userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Échec de la suppression du CV');
  });
});
