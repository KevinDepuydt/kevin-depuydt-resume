import { render, screen } from '@testing-library/react';
import { Sparkles } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import IconAction from 'components/page/IconAction';

describe('IconAction', () => {
  it('looks unavailable when it has an unavailable reason', () => {
    render(<IconAction label="Améliorer" icon={Sparkles} unavailableReason="Liez une offre" />);
    const button = screen.getByRole('button', { name: 'Améliorer' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveClass('opacity-50', 'cursor-not-allowed');
  });

  it('looks normal otherwise', () => {
    render(<IconAction label="Améliorer" icon={Sparkles} />);
    const button = screen.getByRole('button', { name: 'Améliorer' });
    expect(button).not.toHaveAttribute('aria-disabled');
    expect(button).not.toHaveClass('opacity-50');
  });
});
