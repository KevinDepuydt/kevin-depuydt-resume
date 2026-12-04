import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import useConfirm, { ConfirmOptions } from 'components/confirm/useConfirm';

let ask: (options: ConfirmOptions) => Promise<boolean>;

function Harness() {
  const [confirm, dialog] = useConfirm();
  ask = confirm;
  return <>{dialog}</>;
}

function open(options: ConfirmOptions) {
  let result!: Promise<boolean>;
  act(() => {
    result = ask(options);
  });
  return result;
}

test('resolves true on confirm', async () => {
  render(<Harness />);
  const result = open({ title: 'Supprimer ?', confirmLabel: 'Supprimer' });
  userEvent.click(await screen.findByRole('button', { name: 'Supprimer' }));
  await expect(result).resolves.toBe(true);
});

test('resolves false on cancel', async () => {
  render(<Harness />);
  const result = open({ title: 'Supprimer ?' });
  userEvent.click(await screen.findByRole('button', { name: 'Annuler' }));
  await expect(result).resolves.toBe(false);
});

test('resolves false on Escape', async () => {
  render(<Harness />);
  const result = open({ title: 'Supprimer ?' });
  await screen.findByRole('alertdialog');
  userEvent.keyboard('{esc}');
  await expect(result).resolves.toBe(false);
});

test('shows title, description and confirm label', async () => {
  render(<Harness />);
  open({ title: 'Supprimer ce CV ?', description: 'Action irréversible.', confirmLabel: 'Supprimer' });
  expect(await screen.findByText('Supprimer ce CV ?')).toBeInTheDocument();
  expect(screen.getByText('Action irréversible.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Supprimer' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Annuler' })).toBeInTheDocument();
});

test('keeps its text while closing', async () => {
  render(<Harness />);
  const result = open({ title: 'Supprimer ce CV ?', confirmLabel: 'Supprimer' });
  userEvent.click(await screen.findByRole('button', { name: 'Supprimer' }));
  await result;
  // Radix keeps the content mounted during the exit animation: it must not fall back to defaults.
  const dialog = screen.queryByRole('alertdialog');
  if (dialog) {
    expect(dialog).toHaveTextContent('Supprimer ce CV ?');
    expect(dialog).not.toHaveTextContent('Confirmer');
  }
});
