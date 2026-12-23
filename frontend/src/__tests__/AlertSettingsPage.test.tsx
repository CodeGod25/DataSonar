import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'u1', role: 'ADMIN' }, isReady: true }),
}));

const mockListAlertConfigs = jest.fn();
const mockCreateAlertConfig = jest.fn();
const mockDeleteAlertConfig = jest.fn();
const mockTestAlertConfig = jest.fn();
const mockListMetricAlertRules = jest.fn();
const mockCreateMetricAlertRule = jest.fn();
const mockDeleteMetricAlertRule = jest.fn();
const mockTestMetricAlertRule = jest.fn();

jest.mock('@/lib/gateway', () => ({
  listAlertConfigs: (...args: unknown[]) => mockListAlertConfigs(...args),
  createAlertConfig: (...args: unknown[]) => mockCreateAlertConfig(...args),
  deleteAlertConfig: (...args: unknown[]) => mockDeleteAlertConfig(...args),
  testAlertConfig: (...args: unknown[]) => mockTestAlertConfig(...args),
  listMetricAlertRules: (...args: unknown[]) => mockListMetricAlertRules(...args),
  createMetricAlertRule: (...args: unknown[]) => mockCreateMetricAlertRule(...args),
  deleteMetricAlertRule: (...args: unknown[]) => mockDeleteMetricAlertRule(...args),
  testMetricAlertRule: (...args: unknown[]) => mockTestMetricAlertRule(...args),
  getApiErrorMessage: (error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback,
}));

import AlertSettingsPage from '@/app/(dashboard)/settings/alerts/page';

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AlertSettingsPage />
    </QueryClientProvider>
  );
}

describe('AlertSettingsPage', () => {
  beforeEach(() => {
    mockListAlertConfigs.mockReset();
    mockCreateAlertConfig.mockReset();
    mockDeleteAlertConfig.mockReset();
    mockTestAlertConfig.mockReset();
    mockListMetricAlertRules.mockReset();
    mockCreateMetricAlertRule.mockReset();
    mockDeleteMetricAlertRule.mockReset();
    mockTestMetricAlertRule.mockReset();
    mockListMetricAlertRules.mockResolvedValue([]);
  });

  it('renders configured alert rules', async () => {
    mockListAlertConfigs.mockResolvedValue([
      {
        id: 'rule-1',
        name: 'On-call high severity',
        channel: 'EMAIL',
        destination: 'oncall@company.com',
        severityFilter: ['HIGH', 'CRITICAL'],
        sourceFilter: ['orders-stream'],
        isActive: true,
        cooldownMinutes: 15,
        createdAt: '2026-02-01T10:00:00.000Z',
        updatedAt: '2026-02-01T10:00:00.000Z',
      },
    ]);

    renderPage();

    expect(await screen.findByText('On-call high severity')).toBeInTheDocument();
    expect(screen.getByText('oncall@company.com')).toBeInTheDocument();
    expect(screen.getByText(/Sources: orders-stream/)).toBeInTheDocument();
  });

  it('creates a rule with the selected severities and source filter', async () => {
    mockListAlertConfigs.mockResolvedValue([]);
    mockCreateAlertConfig.mockResolvedValue({ id: 'rule-2' });

    renderPage();

    await screen.findByText('No alert rules yet');

    const form = screen.getByRole('button', { name: 'Create rule' }).closest('form') as HTMLFormElement;
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Slack critical' } });
    fireEvent.change(within(form).getByLabelText('Channel'), { target: { value: 'SLACK' } });
    fireEvent.change(within(form).getByLabelText('Destination'), {
      target: { value: '#data-alerts' },
    });
    fireEvent.change(within(form).getByLabelText('Source filter'), {
      target: { value: 'orders-stream, payments-cdc' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Create rule' }));

    await waitFor(() => {
      expect(mockCreateAlertConfig).toHaveBeenCalledWith({
        name: 'Slack critical',
        channel: 'SLACK',
        destination: '#data-alerts',
        severityFilter: ['HIGH', 'CRITICAL'],
        sourceFilter: ['orders-stream', 'payments-cdc'],
        cooldownMinutes: 15,
      });
    });
    expect(await screen.findByText('Alert rule created.')).toBeInTheDocument();
  });

  it('sends a test alert for a rule and shows the result', async () => {
    mockListAlertConfigs.mockResolvedValue([
      {
        id: 'rule-1',
        name: 'On-call high severity',
        channel: 'EMAIL',
        destination: 'oncall@company.com',
        severityFilter: ['HIGH'],
        sourceFilter: [],
        isActive: true,
        cooldownMinutes: 15,
        createdAt: '2026-02-01T10:00:00.000Z',
        updatedAt: '2026-02-01T10:00:00.000Z',
      },
    ]);
    mockTestAlertConfig.mockResolvedValue({ message: 'Test alert sent to oncall@company.com' });

    renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Send test alert for On-call high severity' })
    );

    await waitFor(() => {
      expect(mockTestAlertConfig).toHaveBeenCalledWith('rule-1');
    });
    expect(await screen.findByText('Test alert sent to oncall@company.com')).toBeInTheDocument();
  });

  it('deletes a configured rule', async () => {
    mockListAlertConfigs.mockResolvedValue([
      {
        id: 'rule-1',
        name: 'On-call high severity',
        channel: 'EMAIL',
        destination: 'oncall@company.com',
        severityFilter: ['HIGH'],
        sourceFilter: [],
        isActive: true,
        cooldownMinutes: 15,
        createdAt: '2026-02-01T10:00:00.000Z',
        updatedAt: '2026-02-01T10:00:00.000Z',
      },
    ]);
    mockDeleteAlertConfig.mockResolvedValue(undefined);

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Delete On-call high severity' }));

    await waitFor(() => {
      expect(mockDeleteAlertConfig).toHaveBeenCalledWith('rule-1');
    });
  });
});
