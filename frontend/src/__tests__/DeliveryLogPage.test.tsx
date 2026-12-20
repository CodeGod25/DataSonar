import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockListAlertDeliveries = jest.fn();

jest.mock('@/lib/gateway', () => ({
  listAlertDeliveries: (...args: unknown[]) => mockListAlertDeliveries(...args),
}));

import DeliveryLogPage from '@/app/(dashboard)/settings/deliveries/page';

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <DeliveryLogPage />
    </QueryClientProvider>
  );
}

describe('DeliveryLogPage', () => {
  beforeEach(() => {
    mockListAlertDeliveries.mockReset();
  });

  it('shows delivery attempts with status and error', async () => {
    mockListAlertDeliveries.mockResolvedValue({
      total: 2,
      deliveries: [
        {
          id: 'd-1',
          ruleId: 'rule-1',
          ruleName: 'Billing on-call',
          channel: 'EMAIL',
          destination: 'billing-oncall@example.com',
          alertId: 'evt-1',
          sourceId: 'billing-reports',
          pipelineId: 'billing-reports',
          severity: 'HIGH',
          anomalyTypes: ['quality_degradation'],
          summary: 'Quality drop',
          qualityScore: 0.42,
          status: 'SENT',
          error: null,
          createdAt: '2026-02-01T10:00:00.000Z',
        },
        {
          id: 'd-2',
          ruleId: 'rule-2',
          ruleName: 'Slack critical',
          channel: 'SLACK',
          destination: 'https://hooks.slack.test/1',
          alertId: 'evt-2',
          sourceId: 'orders-stream',
          pipelineId: 'orders-stream',
          severity: 'CRITICAL',
          anomalyTypes: ['schema_drift'],
          summary: 'Schema changed',
          qualityScore: 0.2,
          status: 'FAILED',
          error: 'Request failed with status code 500',
          createdAt: '2026-02-01T09:00:00.000Z',
        },
      ],
    });

    renderPage();

    expect(await screen.findByText('Billing on-call')).toBeInTheDocument();
    expect(screen.getAllByText('Sent').length).toBeGreaterThan(0);
    expect(screen.getByText('Slack critical')).toBeInTheDocument();
    expect(screen.getAllByText('Failed').length).toBeGreaterThan(0);
    expect(screen.getByText('Request failed with status code 500')).toBeInTheDocument();
  });

  it('shows the empty state when there are no deliveries', async () => {
    mockListAlertDeliveries.mockResolvedValue({ deliveries: [], total: 0 });

    renderPage();

    expect(await screen.findByText('No deliveries yet')).toBeInTheDocument();
  });

  it('requests the default page of 50 deliveries', async () => {
    mockListAlertDeliveries.mockResolvedValue({ deliveries: [], total: 0 });

    renderPage();

    await screen.findByText('No deliveries yet');
    expect(mockListAlertDeliveries).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 50, offset: 0 })
    );
  });

  it('applies the status filter and resets the offset', async () => {
    mockListAlertDeliveries.mockResolvedValue({ deliveries: [], total: 0 });

    renderPage();

    await screen.findByText('No deliveries yet');
    fireEvent.click(screen.getByRole('button', { name: 'Failed' }));

    expect(await screen.findByText('No deliveries yet')).toBeInTheDocument();
    expect(mockListAlertDeliveries).toHaveBeenLastCalledWith(
      expect.objectContaining({ limit: 50, offset: 0, status: 'FAILED' })
    );
  });
});
