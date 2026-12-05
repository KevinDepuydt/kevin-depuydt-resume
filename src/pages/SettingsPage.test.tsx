import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cv, Entry, Variant } from 'core/model';
import type { CvPatch } from 'core/patch';
import { variantHash } from 'core/patch';
import { db } from 'db/db';
import { getLibrary, getSetting, listCvs, saveCv, saveEntry, saveOffer, saveProfile, setSetting } from 'db/repository';
import SettingsPage from 'pages/SettingsPage';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const cv: Cv = {
  id: 'a',
  name: 'Existant',
  lang: 'fr',
  theme: 'default',
  template: 'two-columns',
  showPhoto: false,
  headlineVariantId: 'h',
  sections: [],
  updatedAt: '2026-01-01T10:00:00.000Z',
};

beforeEach(async () => {
  await db.delete();
  await db.open();
  await saveCv(cv);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SettingsPage', () => {
  it('shows import error message and keeps data', async () => {
    render(<SettingsPage />);
    const file = new File(['{ not valid'], 'bad.json', { type: 'application/json' });
    userEvent.upload(screen.getByTestId('import-input'), file);
    userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remplacer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/\S/);
    expect((await listCvs()).map((c) => c.name)).toEqual(['Existant']);
  });

  it('saves the api key on blur and uses a password input', async () => {
    const { container } = render(<SettingsPage />);
    await waitFor(() => expect(container.firstElementChild).toHaveAttribute('aria-busy', 'false'));
    const input = screen.getByLabelText('Clé API Anthropic');
    expect(input).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Modèle')).toHaveValue('claude-opus-5-5');
    userEvent.type(input, 'sk-test');
    userEvent.tab();
    await waitFor(async () => expect(await getSetting('anthropicApiKey')).toBe('sk-test'));
  });

  it('does not overwrite typed input with a slow load nor save an unchanged value', async () => {
    await setSetting('anthropicApiKey', 'stored-key');
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const table = db.settings;
    const realGet = table.get.bind(table) as (key: string) => ReturnType<typeof table.get>;
    const get = vi.spyOn(table, 'get').mockImplementation((async (key: string) => {
      await gate;
      return realGet(key);
    }) as unknown as typeof table.get);
    const put = vi.spyOn(table, 'put');
    render(<SettingsPage />);
    userEvent.click(screen.getByLabelText('Modèle'));
    userEvent.tab();
    expect(put).not.toHaveBeenCalled();

    const input = screen.getByLabelText('Clé API Anthropic');
    userEvent.type(input, 'typed');
    release();
    await waitFor(() => expect(get).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(input).toHaveValue('typed');
  });

  it('shows an error when the export fails', async () => {
    // No profile in the db: exportAll() rejects.
    render(<SettingsPage />);
    userEvent.click(screen.getByRole('button', { name: 'Exporter' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Échec de l’export');
  });

  it('does not import when the dialog is cancelled', async () => {
    render(<SettingsPage />);
    const file = new File(['{ not valid'], 'bad.json', { type: 'application/json' });
    userEvent.upload(screen.getByTestId('import-input'), file);
    userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect((await listCvs()).map((c) => c.name)).toEqual(['Existant']);
  });

  it('toggles API key visibility', () => {
    render(<SettingsPage />);
    const input = screen.getByLabelText('Clé API Anthropic');
    userEvent.click(screen.getByRole('button', { name: 'Afficher la clé' }));
    expect(input).toHaveAttribute('type', 'text');
    userEvent.click(screen.getByRole('button', { name: 'Masquer la clé' }));
    expect(input).toHaveAttribute('type', 'password');
  });

  describe('patch import', () => {
    const variant = (id: string, title: string): Variant => ({
      id,
      name: id,
      content: { fr: { title, introduction: `intro ${title}` }, en: { title, introduction: title } },
    });
    const entry: Entry = {
      id: 'e1',
      kind: 'experience',
      facts: { company: 'Acme' },
      variants: [variant('v1', 'Dev')],
    };
    const patchCv: Cv = { ...cv, id: 'ats-cv', name: 'CV Offre', offerId: 'o1', headlineVariantId: 'ats-h' };
    const basePatch = (): CvPatch => ({
      kind: 'cv-factory-patch',
      schemaVersion: 1,
      createdAt: '2026-12-05T10:00:00.000Z',
      offerId: 'o1',
      note: 'Note de test',
      base: { exportedAt: '2026-12-05T09:00:00.000Z', variantHashes: {} },
      headlineVariants: [variant('ats-h', 'Accroche ciblée')],
      entryVariants: [{ entryId: 'e1', variant: variant('ats-v', 'Dev ciblé') }],
      cvs: [patchCv],
    });

    beforeEach(async () => {
      await saveProfile({
        name: 'Moi',
        contact: { email: '', phone: '', linkedin: '', github: '' },
        headlines: [variant('h', 'Base')],
      });
      await saveEntry(entry);
      await saveOffer({ id: 'o1', title: 'Offre', rawText: 'x' });
    });

    const upload = (patch: CvPatch) =>
      userEvent.upload(
        screen.getByTestId('patch-input'),
        new File([JSON.stringify(patch)], 'patch.json', { type: 'application/json' }),
      );
    const renderPage = () =>
      render(
        <MemoryRouter>
          <SettingsPage />
        </MemoryRouter>,
      );

    it('reviews then applies a valid patch', async () => {
      renderPage();
      userEvent.click(screen.getByRole('button', { name: 'Importer un patch' }));
      upload(basePatch());
      const dialog = await screen.findByRole('dialog');
      expect(dialog).toHaveTextContent('Note de test');
      expect(dialog).toHaveTextContent('CV Offre');
      expect(dialog).toHaveTextContent('Dev ciblé');
      expect(dialog).toHaveTextContent('Accroche ciblée');
      // Radix sets pointer-events: none on the body while the dialog mounts.
      await waitFor(() => userEvent.click(within(dialog).getByRole('button', { name: 'Appliquer' })));
      const link = await screen.findByRole('link', { name: 'Ouvrir le CV' });
      expect(link).toHaveAttribute('href', '/cv/ats-cv');
      expect(toast.success).toHaveBeenCalledWith('Patch appliqué');
      const library = await getLibrary();
      expect(library.entries[0].variants.map((v) => v.id)).toEqual(['v1', 'ats-v']);
      expect(library.entries[0].variants[0]).toEqual(entry.variants[0]);
      expect(library.profile.headlines.map((v) => v.id)).toEqual(['h', 'ats-h']);
      expect((await listCvs()).map((c) => c.id).sort()).toEqual(['a', 'ats-cv']);
    });

    it('shows validation errors and leaves the base unchanged', async () => {
      renderPage();
      const patch = basePatch();
      patch.entryVariants[0].variant.id = 'v1';
      upload(patch);
      expect(await screen.findByRole('alert')).toHaveTextContent('déjà existant');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect((await getLibrary()).entries[0].variants).toHaveLength(1);
    });

    it('warns about stale variants and still applies', async () => {
      renderPage();
      const patch = basePatch();
      patch.base.variantHashes = { 'e1/v1': variantHash(variant('v1', 'Autre')) };
      upload(patch);
      const dialog = await screen.findByRole('dialog');
      expect(dialog).toHaveTextContent("modifiée depuis l'export");
      // Radix sets pointer-events: none on the body while the dialog mounts.
      await waitFor(() => userEvent.click(within(dialog).getByRole('button', { name: 'Appliquer' })));
      await screen.findByRole('link', { name: 'Ouvrir le CV' });
      expect((await getLibrary()).entries[0].variants).toHaveLength(2);
    });
  });
});
