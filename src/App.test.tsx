import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import App from 'App';

// Keep the test independent from photo persistence: fake-indexeddb cannot store jsdom Blobs.
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network in tests'))));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test('renders the resume owner name', async () => {
  render(<App />);
  expect(await screen.findByText('Kevin Depuydt')).toBeInTheDocument();
  expect(screen.getByText('Expérience professionnelle')).toBeInTheDocument();
});
