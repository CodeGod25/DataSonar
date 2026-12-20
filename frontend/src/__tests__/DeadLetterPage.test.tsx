import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockFetchDeadLetters = jest.fn();

jest.mock('@/lib/gateway', () => ({
  fetchDeadLetters: (...args: unknown[]) => mockFetchDeadLetters(...args),
}));

import DeadLetterPage from '@/app/(dashboard)/dlq/page';

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <DeadLetterPage />
    </QueryClientProvider>
  );
}

describe('DeadLetterPage', () => {
  beforeEach(() => {
    mockFetchDeadLetters.mockReset();
  });

  it('shows rejected events with errors and payload', async () => {
    mockFetchDeadLetters.mockResolvedValue([
      {
        receivedAt: '2026-02-01T10:00:00.000Z',
        sourceId: 'support-tickets',
        sourceName: 'support-tickets',
        sourceType: 'api',
        eventId: 'evt-1',
        sourceIp: '10.0.0.5',
        errors: [{ field: 'price', message: 'must be a number' }],
        payload: '{"price":"free"}',
      },
    ]);

    renderPage();

    expect(await screen.findByText('support-tickets')).toBeInTheDocument();
    expect(screen.getByText('price: must be a number')).toBeInTheDocument();
    expect(screen.getByText(/evt-1/)).toBeInTheDocument();
    expect(screen.getByText('View payload')).toBeInTheDocument();
    expect(screen.getByText(/"price": "free"/)).toBeInTheDocument();
  });

  it('shows the empty state when there are no rejected events', async () => {
    mockFetchDeadLetters.mockResolvedValue([]);

    renderPage();

    expect(await screen.findByText('No rejected events')).toBeInTheDocument();
  });

  it('requests the default limit of 50 events', async () => {
    mockFetchDeadLetters.mockResolvedValue([]);

    renderPage();

    await screen.findByText('No rejected events');
    expect(mockFetchDeadLetters).toHaveBeenCalledWith(50);
  });
});
