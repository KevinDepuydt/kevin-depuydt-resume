import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cv } from 'core/model';
import { db } from 'db/db';
import { getSetting, listCvs, saveCv } from 'db/repository';
import SettingsPage from 'pages/SettingsPage';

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
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<SettingsPage />);
    const file = new File(['{ not valid'], 'bad.json', { type: 'application/json' });
    userEvent.upload(screen.getByTestId('import-input'), file);
    expect(await screen.findByRole('alert')).toHaveTextContent(/\S/);
    expect((await listCvs()).map((c) => c.name)).toEqual(['Existant']);
  });

  it('saves the api key on blur and uses a password input', async () => {
    render(<SettingsPage />);
    const input = screen.getByLabelText('Clé API Anthropic');
    expect(input).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Modèle')).toHaveValue('claude-sonnet-5-5');
    userEvent.type(input, 'sk-test');
    userEvent.tab();
    await waitFor(async () => expect(await getSetting('anthropicApiKey')).toBe('sk-test'));
  });
});
