import { render, screen } from '@testing-library/react';
import App from './App';

test('renders auth login form by default', () => {
  render(<App />);
  expect(screen.getByPlaceholderText(/username/i)).toBeInTheDocument();
  expect(screen.getByPlaceholderText(/password/i)).toBeInTheDocument();
});
