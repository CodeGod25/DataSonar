'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw, ScrollText } from 'lucide-react';
import { PageContainer, PageError, PageHeader, PageLoading } from '@/components/layout/Page';
import { useAuth } from '@/hooks/useAuth';
import { listAuditLogs, type AuditAction, type AuditLogItem } from '@/lib/gateway';
import { formatDateTime } from '@/lib/utils';

const PAGE_SIZE = 50;
const actionOptions: Array<AuditAction | 'ALL'> = [
  'ALL',
  'LOGIN',
  'CREATE',
  'UPDATE',
  'DELETE',
  'API_CALL',
];

export default function AuditLogPage() {
  const { user } = useAuth();
  const [action, setAction] = useState<AuditAction | 'ALL'>('ALL');
  const [offset, setOffset] = useState(0);

  const logsQuery = useQuery({
    queryKey: ['audit-logs', action, offset],
    queryFn: () =>
      listAuditLogs({
        limit: PAGE_SIZE,
        offset,
        action: action === 'ALL' ? undefined : action,
      }),
    retry: false,
    enabled: user?.role === 'ADMIN',
  });

  if (user?.role !== 'ADMIN') {
    return (
      <PageContainer>
        <PageHeader title="Audit log" description="Sign-ins and configuration changes" />
        <p className="max-w-xl rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-ink-secondary">
          Only admins can view the audit log.
        </p>
      </PageContainer>
    );
  }

  if (logsQuery.isLoading) {
    return <PageLoading label="Loading audit log" />;
  }

  if (logsQuery.error) {
    return <PageError message="Could not load the audit log. Check that the Gateway is running." />;
  }

  const logs: AuditLogItem[] = logsQuery.data?.logs || [];
  const total = logsQuery.data?.total || 0;
  const hasPrev = offset > 0;
  const hasNext = offset + PAGE_SIZE < total;

  return (
    <PageContainer>
      <PageHeader title="Audit log" description="Sign-ins and configuration changes, newest first">
        <button
          type="button"
          onClick={() => logsQuery.refetch()}
          disabled={logsQuery.isFetching}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98] disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${logsQuery.isFetching ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </PageHeader>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <label className="sr-only" htmlFor="audit-action-filter">
          Action
        </label>
        <select
          id="audit-action-filter"
          value={action}
          onChange={(event) => {
            setAction(event.target.value as AuditAction | 'ALL');
            setOffset(0);
          }}
          className="h-10 rounded-full border border-line bg-surface px-4 text-sm text-ink outline-none transition-colors hover:border-ink/20 focus:border-accent/60"
        >
          {actionOptions.map((option) => (
            <option key={option} value={option}>
              {option === 'ALL' ? 'All actions' : option}
            </option>
          ))}
        </select>
        <span className="text-xs text-ink-muted">{total} entries</span>
      </div>

      {logs.length === 0 ? (
        <div className="flex max-w-xl flex-col items-start rounded-3xl border border-dashed border-line-strong bg-surface px-6 py-10">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-overlay text-ink-secondary">
            <ScrollText className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold tracking-[-0.01em] text-ink">
            No audit entries
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Sign-ins and changes to pipelines, alert rules, keys, and users appear here.
          </p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-3xl border border-line bg-surface shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs text-ink-muted">
                <tr>
                  <th className="px-5 py-3 font-medium">Time</th>
                  <th className="px-5 py-3 font-medium">User</th>
                  <th className="px-5 py-3 font-medium">Action</th>
                  <th className="px-5 py-3 font-medium">Resource</th>
                  <th className="px-5 py-3 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {logs.map((entry) => (
                  <tr key={entry.id} className="align-top">
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-ink-muted tabular-nums">
                      {formatDateTime(entry.createdAt)}
                    </td>
                    <td className="px-5 py-3 text-xs text-ink-secondary">
                      {entry.user ? entry.user.email : 'system'}
                    </td>
                    <td className="px-5 py-3">
                      <span className="rounded-full bg-overlay px-2.5 py-0.5 font-mono text-[11px] text-ink-secondary">
                        {entry.action}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs text-ink">
                      {entry.resource}
                      {entry.resourceId ? (
                        <span className="block font-mono text-[11px] text-ink-muted">
                          {entry.resourceId}
                        </span>
                      ) : null}
                    </td>
                    <td className="max-w-xs px-5 py-3 font-mono text-[11px] text-ink-muted">
                      {entry.details ? JSON.stringify(entry.details) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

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
