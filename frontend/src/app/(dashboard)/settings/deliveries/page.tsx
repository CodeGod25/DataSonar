'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History, RefreshCw } from 'lucide-react';
import { PageContainer, PageError, PageHeader, PageLoading } from '@/components/layout/Page';
import {
  listAlertDeliveries,
  type AlertDeliveryItem,
  type AlertDeliveryStatus,
  type AlertChannel,
} from '@/lib/gateway';
import { cn, formatDateTime } from '@/lib/utils';

const PAGE_SIZE = 50;

const statusTone: Record<AlertDeliveryStatus, string> = {
  SENT: 'bg-ok-soft text-ok',
  FAILED: 'bg-crit-soft text-crit',
  SUPPRESSED: 'bg-overlay text-ink-secondary',
};

const statusLabel: Record<AlertDeliveryStatus, string> = {
  SENT: 'Sent',
  FAILED: 'Failed',
  SUPPRESSED: 'Suppressed',
};

const statusOptions: Array<AlertDeliveryStatus | 'ALL'> = ['ALL', 'SENT', 'FAILED', 'SUPPRESSED'];
const channelOptions: Array<AlertChannel | 'ALL'> = ['ALL', 'EMAIL', 'SLACK', 'WEBHOOK'];

const segmentButton = 'h-9 rounded-full px-4 text-sm font-medium transition-colors';
const segmentActive = 'bg-surface text-ink shadow-sm';
const segmentIdle = 'text-ink-secondary hover:text-ink';

export default function DeliveryLogPage() {
  const [status, setStatus] = useState<AlertDeliveryStatus | 'ALL'>('ALL');
  const [channel, setChannel] = useState<AlertChannel | 'ALL'>('ALL');
  const [offset, setOffset] = useState(0);

  const { data, isLoading, error, isFetching, refetch } = useQuery({
    queryKey: ['alert-deliveries', status, channel, offset],
    queryFn: () =>
      listAlertDeliveries({
        limit: PAGE_SIZE,
        offset,
        status: status === 'ALL' ? undefined : status,
        channel: channel === 'ALL' ? undefined : channel,
      }),
    retry: false,
    refetchInterval: 15000,
  });

  if (isLoading) {
    return <PageLoading label="Loading delivery log" />;
  }

  if (error) {
    return (
      <PageError message="Could not load the delivery log. Check that the alert service is running." />
    );
  }

  const deliveries: AlertDeliveryItem[] = data?.deliveries || [];
  const total = data?.total || 0;
  const hasPrev = offset > 0;
  const hasNext = offset + PAGE_SIZE < total;

  return (
    <PageContainer>
      <PageHeader title="Delivery log" description="Alert delivery attempts, newest first. Refreshes every 15 seconds.">
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh
        </button>
      </PageHeader>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-full bg-raised p-1">
          {statusOptions.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setStatus(option);
                setOffset(0);
              }}
              aria-pressed={status === option}
              className={cn(segmentButton, status === option ? segmentActive : segmentIdle)}
            >
              {option === 'ALL' ? 'All' : statusLabel[option]}
            </button>
          ))}
        </div>

        <label className="sr-only" htmlFor="delivery-channel-filter">
          Channel
        </label>
        <select
          id="delivery-channel-filter"
          value={channel}
          onChange={(event) => {
            setChannel(event.target.value as AlertChannel | 'ALL');
            setOffset(0);
          }}
          className="h-10 rounded-full border border-line bg-surface px-4 text-sm text-ink outline-none transition-colors hover:border-ink/20 focus:border-accent/60"
        >
          {channelOptions.map((option) => (
            <option key={option} value={option}>
              {option === 'ALL' ? 'All channels' : option}
            </option>
          ))}
        </select>

        <span className="text-xs text-ink-muted" aria-live="polite">
          {total} {total === 1 ? 'attempt' : 'attempts'}
        </span>
      </div>

      {deliveries.length === 0 ? (
        <div className="motion-rise flex max-w-xl flex-col items-start rounded-3xl border border-dashed border-line-strong bg-surface px-6 py-10">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-overlay text-ink-secondary">
            <History className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold tracking-[-0.01em] text-ink">
            No deliveries yet
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Each alert sent, failed, or suppressed by a rule appears here.
          </p>
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {deliveries.map((delivery) => (
              <li
                key={delivery.id}
                className="motion-rise rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-ink">{delivery.ruleName}</p>
                      <span className="rounded-full bg-overlay px-2.5 py-0.5 font-mono text-[11px] text-ink-secondary">
                        {delivery.channel}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium ${statusTone[delivery.status]}`}
                      >
                        {statusLabel[delivery.status]}
                      </span>
                    </div>
                    <p className="mt-1 break-all font-mono text-xs text-ink-secondary">
                      {delivery.destination}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-xs text-ink-muted tabular-nums">
                    {formatDateTime(delivery.createdAt)}
                  </span>
                </div>

                <p className="mt-3 text-sm text-ink-secondary">
                  {delivery.summary || 'No summary'}
                </p>

                <p className="mt-2 font-mono text-xs text-ink-muted">
                  {delivery.sourceId || 'unknown source'}
                  {delivery.severity ? ` · ${delivery.severity}` : ''}
                  {delivery.alertId ? ` · ${delivery.alertId}` : ''}
                </p>

                {delivery.error && (
                  <p className="mt-3 rounded-2xl border border-crit/20 bg-crit-soft px-4 py-2.5 font-mono text-xs text-crit">
                    {delivery.error}
                  </p>
                )}
              </li>
            ))}
          </ul>

          {(hasPrev || hasNext) && (
            <div className="mt-6 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                disabled={!hasPrev}
                className="inline-flex h-10 items-center rounded-full border border-ink/15 bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink/30 disabled:opacity-50"
              >
                Previous
              </button>
              <p className="font-mono text-xs text-ink-muted tabular-nums">
                {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total}
              </p>
              <button
                type="button"
                onClick={() => setOffset(offset + PAGE_SIZE)}
                disabled={!hasNext}
                className="inline-flex h-10 items-center rounded-full border border-ink/15 bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink/30 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </PageContainer>
  );
}
