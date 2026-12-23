'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { OverviewMetrics } from '@/lib/types';
import { formatCompact, formatDate, formatScore, formatStatusLabel } from '@/lib/utils';

interface SharedPipeline {
  id: string;
  name: string;
  sourceType: string;
  status: string;
  lastEventAt: string | null;
  eventCount: string;
  latestQualityScore: number | null;
}

interface SharedOverview {
  metrics: OverviewMetrics;
  pipelines: SharedPipeline[];
  generatedAt: string;
}

export default function SharePage() {
  const [data, setData] = useState<SharedOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token') || '';
    if (!token) {
      setError('This link has no token. Ask for a new link from the Overview page.');
      setLoading(false);
      return;
    }

    api
      .get('/public/overview', { params: { token } })
      .then((response) => {
        setData(response.data as SharedOverview);
      })
      .catch(() => {
        setError('This link is not valid or has expired. Ask for a new link from the Overview page.');
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-16 text-sm text-ink-secondary">
        Loading shared dashboard...
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-16">
        <h1 className="text-xl font-semibold text-ink">DataSonar shared view</h1>
        <p role="alert" className="mt-4 max-w-xl rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit">
          {error}
        </p>
      </main>
    );
  }

  const { metrics } = data;
  const stats = [
    { label: 'Total events', value: formatCompact(metrics.totalEvents) },
    { label: 'Avg quality score', value: formatScore(metrics.avgQualityScore) },
    { label: 'Active alerts', value: formatCompact(metrics.activeAlerts) },
    { label: 'Anomalies (24h)', value: formatCompact(metrics.anomaliesDetected) },
  ];

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">DataSonar</p>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">Shared overview</h1>
          <p className="mt-1 text-sm text-ink-secondary">Read-only view. Last updated {formatDate(data.generatedAt)}.</p>
        </div>
      </header>

      <section className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-3xl border border-line bg-surface p-5 shadow-sm">
            <p className="text-xs text-ink-secondary">{stat.label}</p>
            <p className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-ink tabular-nums">{stat.value}</p>
          </div>
        ))}
      </section>

      <section className="mt-8 overflow-hidden rounded-3xl border border-line bg-surface shadow-sm">
        <div className="border-b border-line px-5 py-3.5">
          <h2 className="text-base font-medium text-ink">Pipelines</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-ink-muted">
                <th className="px-5 py-3 font-medium">Pipeline</th>
                <th className="px-5 py-3 font-medium">Source</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 text-right font-medium">Events</th>
                <th className="px-5 py-3 text-right font-medium">Quality</th>
                <th className="px-5 py-3 font-medium">Last event</th>
              </tr>
            </thead>
            <tbody>
              {data.pipelines.map((pipeline) => (
                <tr key={pipeline.id} className="border-b border-line last:border-0">
                  <td className="px-5 py-3 font-medium text-ink">{pipeline.name}</td>
                  <td className="px-5 py-3 text-ink-secondary">{pipeline.sourceType}</td>
                  <td className="px-5 py-3 text-ink-secondary">{formatStatusLabel(pipeline.status)}</td>
                  <td className="px-5 py-3 text-right font-mono text-xs text-ink-secondary tabular-nums">
                    {formatCompact(Number(pipeline.eventCount) || 0)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-xs text-ink-secondary tabular-nums">
                    {formatScore(pipeline.latestQualityScore)}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-ink-muted">
                    {pipeline.lastEventAt ? formatDate(pipeline.lastEventAt) : 'No events yet'}
                  </td>
                </tr>
              ))}
              {data.pipelines.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-ink-muted">
                    No pipelines yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
