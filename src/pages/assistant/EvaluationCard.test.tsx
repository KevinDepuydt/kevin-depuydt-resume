import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { EvaluationResult } from 'core/assistant/evaluate';
import EvaluationCard from 'pages/assistant/EvaluationCard';

const result: EvaluationResult = {
  n: 5,
  total: 5,
  mean: 58.8,
  stdDev: 3.7,
  min: 55,
  max: 64,
  unstable: false,
  criteria: [
    { label: 'React', proved: 4, mentioned: 1, absent: 0 },
    { label: 'GraphQL', proved: 0, mentioned: 2, absent: 3 },
  ],
  signals: [{ text: 'Soft skills auto-déclarées', count: 3 }],
  improvements: [
    { text: 'Chiffrer les résultats', count: 4 },
    { text: 'Préciser GraphQL', count: 2 },
  ],
  evaluatedAt: '2026-12-09T10:00:00.000Z',
};

describe('EvaluationCard', () => {
  it('shows the statistics with French number formatting', () => {
    render(<EvaluationCard result={result} onTreat={vi.fn()} />);
    expect(screen.getByText('Recruteurs (n = 5) : moyenne 58,8 · écart-type 3,7 · min 55 · max 64')).toBeInTheDocument();
    expect(screen.queryByText("Évaluation instable : les recruteurs ne s'accordent pas")).not.toBeInTheDocument();
    expect(screen.queryByText(/réponses valides/)).not.toBeInTheDocument();
  });

  it('shows the per-criterion agreement table', () => {
    render(<EvaluationCard result={result} onTreat={vi.fn()} />);
    const table = screen.getByRole('table');
    const headers = within(table).getAllByRole('columnheader').map((th) => th.textContent);
    expect(headers).toEqual(['Critère requis', 'Prouvé', 'Mentionné', 'Absent']);
    const rows = within(table).getAllByRole('row').slice(1).map((tr) => within(tr).getAllByRole('cell').map((td) => td.textContent));
    expect(rows).toEqual([
      ['React', '4/5', '1/5', '0/5'],
      ['GraphQL', '0/5', '2/5', '3/5'],
    ]);
  });

  it('flags an unstable evaluation and invalid answers', () => {
    render(<EvaluationCard result={{ ...result, n: 4, unstable: true, stdDev: 12.25 }} onTreat={vi.fn()} />);
    expect(screen.getByText("Évaluation instable : les recruteurs ne s'accordent pas")).toBeInTheDocument();
    expect(screen.getByText('Évaluation sur 4 réponses valides sur 5')).toBeInTheDocument();
    expect(screen.getByText(/écart-type 12,3/)).toBeInTheDocument();
  });

  it('lists recurring signals and improvements with their counts', () => {
    render(<EvaluationCard result={result} onTreat={vi.fn()} />);
    const signals = screen.getByRole('list', { name: 'Signaux négatifs récurrents' });
    expect(within(signals).getByText('Soft skills auto-déclarées (3/5)')).toBeInTheDocument();
    const improvements = screen.getByRole('list', { name: 'Améliorations récurrentes' });
    expect(within(improvements).getByText('Chiffrer les résultats (4/5)')).toBeInTheDocument();
    expect(within(improvements).getByText('Préciser GraphQL (2/5)')).toBeInTheDocument();
  });

  it('« Traiter » sends the improvement text', async () => {
    const onTreat = vi.fn();
    render(<EvaluationCard result={result} onTreat={onTreat} />);
    const improvements = screen.getByRole('list', { name: 'Améliorations récurrentes' });
    await userEvent.click(within(improvements).getAllByRole('button', { name: 'Traiter' })[1]);
    expect(onTreat).toHaveBeenCalledWith('Préciser GraphQL');
  });
});
