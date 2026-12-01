import { render, screen } from '@testing-library/react';
import App from 'App';

test('renders the resume owner name', () => {
  render(<App />);
  expect(screen.getByText('Kevin Depuydt')).toBeInTheDocument();
});
