import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import App from 'App';

// Keep the test independent from photo persistence: fake-indexeddb cannot store jsdom Blobs.
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network in tests'))));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test('seeds the database and lists the cvs', async () => {
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Mes CV' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Réglages' })).toBeInTheDocument();
  expect(within(await screen.findByRole('list', { name: 'CV' })).getAllByRole('listitem')).toHaveLength(1);
});
