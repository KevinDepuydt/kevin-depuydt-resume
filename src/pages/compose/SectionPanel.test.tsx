import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Cv, Entry } from 'core/model';
import SectionPanel from 'pages/compose/SectionPanel';

const skill = (id: string, fr: string): Entry => ({
  id,
  kind: 'skill',
  facts: {},
  variants: [
    { id: `${id}-v`, name: 'par défaut', content: { fr: { label: fr }, en: { label: fr } } },
    { id: `${id}-w`, name: 'court', content: { fr: { label: fr }, en: { label: fr } } },
  ],
});

const entries = [skill('s1', 'TypeScript'), skill('s2', 'Réseaux')];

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

function setup(onChange = vi.fn()) {
  render(
    <SectionPanel cv={cv} kind="skill" title="Compétences" entries={entries} onChange={onChange} showMoveButtons onMoveUp={vi.fn()} />,
  );
  return onChange;
}

describe('SectionPanel', () => {
  it('shows selected / total count in the header', () => {
    setup();
    expect(screen.getByText('1/2')).toBeInTheDocument();
  });

  it('is expanded by default and collapses from the header', () => {
    setup();
    const trigger = screen.getByRole('button', { name: /^Compétences/ });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('checkbox', { name: 'Réseaux' })).toBeInTheDocument();
    userEvent.click(trigger);
    expect(screen.queryByRole('checkbox', { name: 'Réseaux' })).not.toBeInTheDocument();
  });

  it('toggles an entry with its checkbox', () => {
    const onChange = setup();
    userEvent.click(screen.getByRole('checkbox', { name: 'Réseaux' }));
    const fn = onChange.mock.calls[0][0] as (c: Cv) => Cv;
    expect(fn(cv).sections[0].items.map((i) => i.entryId)).toEqual(['s1', 's2']);
  });

  it('opens the text editor with the pencil button', () => {
    setup();
    const edit = screen.getByRole('button', { name: 'Modifier le texte de TypeScript' });
    expect(edit).toHaveAttribute('aria-expanded', 'false');
    userEvent.click(edit);
    expect(edit).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('textbox').length).toBeGreaterThan(0);
  });

  it('keeps accessible names for moves, variants and drag handle', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Monter la section Compétences' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Descendre la section Compétences' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Variante de TypeScript' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Déplacer' })).toHaveLength(1);
  });
});
