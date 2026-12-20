import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mockReplace = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

const mockLoginWithEmail = jest.fn();
const mockGetApiErrorMessage = jest.fn((error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback
);

jest.mock('@/lib/gateway', () => ({
  loginWithEmail: (...args: unknown[]) => mockLoginWithEmail(...args),
  getApiErrorMessage: (error: unknown, fallback: string) =>
    mockGetApiErrorMessage(error, fallback),
}));

import LoginPage from '@/app/(auth)/login/page';

describe('LoginPage', () => {
  beforeEach(() => {
    mockReplace.mockReset();
    mockLoginWithEmail.mockReset();
  });

  it('renders the sign in form', () => {
    render(<LoginPage />);
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('signs in and sends the user to the overview', async () => {
    mockLoginWithEmail.mockResolvedValue({ id: 'u1', email: 'admin@datasonar.io' });

    render(<LoginPage />);
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: ' admin@datasonar.io ' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'admin123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(mockLoginWithEmail).toHaveBeenCalledWith('admin@datasonar.io', 'admin123!');
      expect(mockReplace).toHaveBeenCalledWith('/overview');
    });
  });

  it('shows an error when sign in fails', async () => {
    mockLoginWithEmail.mockRejectedValue(new Error('Invalid email or password'));

    render(<LoginPage />);
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'wrong@datasonar.io' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'wrong-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
