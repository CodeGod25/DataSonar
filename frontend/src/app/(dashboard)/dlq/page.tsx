'use client';

import { useQuery } from '@tanstack/react-query';
import { Inbox, RefreshCw } from 'lucide-react';
import { PageContainer, PageError, PageHeader, PageLoading } from '@/components/layout/Page';
import { fetchDeadLetters, type DeadLetterEvent } from '@/lib/gateway';
import { formatDateTime } from '@/lib/utils';

function formatPayload(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export default function DeadLetterPage() {
  const { data: events, isLoading, error, isFetching, refetch } = useQuery({
    queryKey: ['dlq'],
    queryFn: () => fetchDeadLetters(50),
    retry: false,
  });

  if (isLoading) {
    return <PageLoading label="Loading dead letter queue" />;
  }

  if (error) {
    return <PageError message="Could not load the dead letter queue. Check that Ingestion is running" />;
  }

  const items: DeadLetterEvent[] = events || [];

  return (
    <PageContainer>
      <PageHeader title="Dead letter" description="Events rejected at ingestion, newest first">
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

      {items.length === 0 ? (
        <div className="motion-rise flex max-w-xl flex-col items-start rounded-3xl border border-dashed border-line-strong bg-surface px-6 py-10">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-overlay text-ink-secondary">
            <Inbox className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold tracking-[-0.01em] text-ink">No rejected events</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Events that fail validation at ingestion appear here with the payload and the errors.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((event, index) => (
            <li
              key={`${event.eventId || 'event'}-${event.receivedAt}-${index}`}
              className="motion-rise rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    {event.sourceName || event.sourceId || 'Unknown source'}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-ink-muted">
                    {event.sourceType || 'unknown type'}
                    {event.eventId ? ` · ${event.eventId}` : ''}
                    {event.sourceIp ? ` · ${event.sourceIp}` : ''}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-xs text-ink-muted tabular-nums">
                  {formatDateTime(event.receivedAt)}
                </span>
              </div>

              {event.errors.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {event.errors.map((item, errorIndex) => (
                    <li
                      key={`${item.field}-${errorIndex}`}
                      className="rounded-full bg-crit-soft px-2.5 py-1 font-mono text-[11px] text-crit"
                    >
                      {item.field ? `${item.field}: ` : ''}
                      {item.message}
                    </li>
                  ))}
                </ul>
              )}

              <details className="mt-3 group">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-accent hover:underline">
                  View payload
                </summary>
                <pre className="mt-2 max-h-72 overflow-auto rounded-2xl border border-line bg-canvas p-3 font-mono text-xs leading-relaxed text-ink">
                  {formatPayload(event.payload)}
                </pre>
              </details>
            </li>
          ))}
        </ul>
      )}
    </PageContainer>
  );
}
