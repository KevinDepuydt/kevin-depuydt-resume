import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from 'db/db';
import PrintPage from 'pages/PrintPage';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('PrintPage', () => {
  it('shows a not-found message for an unknown cv', async () => {
    render(
      <MemoryRouter initialEntries={['/cv/nope/print']}>
        <Routes>
          <Route path="/cv/:id/print" element={<PrintPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('CV introuvable')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Retour à la liste' })).toHaveAttribute('href', '/');
  });
});
