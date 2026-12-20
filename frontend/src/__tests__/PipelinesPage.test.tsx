import { render, screen } from '@testing-library/react';

const mockUseAuth = jest.fn();

jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
  canEditPipelines: (role?: string) => role === 'ADMIN' || role === 'EDITOR',
}));

jest.mock('@/hooks/useDashboardData', () => ({
  usePipelines: () => ({
    data: [
      {
        id: 'pipeline-1',
        name: 'orders-stream',
        sourceType: 'stream',
        status: 'ACTIVE',
        lastEventAt: '2026-02-01T10:00:00.000Z',
        eventCount: '42',
        createdAt: '2026-01-01T10:00:00.000Z',
        latestQualityScore: 92.5,
      },
    ],
    isLoading: false,
    error: null,
    isFetching: false,
    refetch: jest.fn(),
  }),
}));

import PipelinesPage from '@/app/(dashboard)/pipelines/page';

describe('PipelinesPage', () => {
  beforeEach(() => {
    mockUseAuth.mockReset();
  });

  it('lists pipelines and hides create for viewers', () => {
    mockUseAuth.mockReturnValue({ user: { id: 'u1', role: 'VIEWER' }, isReady: true });

    render(<PipelinesPage />);

    expect(screen.getByRole('heading', { name: 'Pipelines' })).toBeInTheDocument();
    expect(screen.getByText('orders-stream')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /New pipeline/i })).not.toBeInTheDocument();
  });

  it('shows the create link for editors and admins', () => {
    mockUseAuth.mockReturnValue({ user: { id: 'u2', role: 'EDITOR' }, isReady: true });

    render(<PipelinesPage />);

    const createLink = screen.getByRole('link', { name: /New pipeline/i });
    expect(createLink).toHaveAttribute('href', '/pipelines/new');
  });
});
