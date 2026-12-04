import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cv } from 'core/model';
import { db } from 'db/db';
import { getSetting, listCvs, saveCv, setSetting } from 'db/repository';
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
});
