'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BrainCircuit, RefreshCw, RotateCw } from 'lucide-react';
import { PageContainer, PageError, PageHeader, PageLoading } from '@/components/layout/Page';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/utils';

interface ModelArtifact {
  name: string;
  sizeBytes: number;
  modifiedAt: string;
}

interface ModelInfo {
  sourceId: string;
  loaded: boolean;
  drift: boolean;
  trainedAt: string | null;
  updatedAt: string | null;
  qualityMean: number | null;
  qualityStd: number | null;
  volumeMean: number | null;
  dataPoints: number | null;
  historyPoints: number;
  artifacts: ModelArtifact[];
}

interface ModelsResponse {
  models: ModelInfo[];
}

function getModelErrorMessage(error: unknown, fallback: string): string {
  const data = (
    error as { response?: { data?: { error?: string; detail?: string; message?: string } } }
  )?.response?.data;
  return data?.error || data?.detail || data?.message || fallback;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatNumber(value: number | null, digits = 3): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return Number(value).toFixed(digits);
}

export default function MLModelsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canRetrain = user?.role === 'ADMIN' || user?.role === 'EDITOR';

  const modelsQuery = useQuery({
    queryKey: ['ml-models'],
    queryFn: async () => {
      const { data } = await api.get<ModelsResponse>('/models');
      return data.models || [];
    },
    retry: false,
    refetchInterval: 30000,
  });

  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [retrainingId, setRetrainingId] = useState<string | null>(null);

  const retrainMutation = useMutation({
    mutationFn: async (sourceId: string) => {
      const { data } = await api.post<{ message?: string }>(
        `/models/${encodeURIComponent(sourceId)}/retrain`
      );
      return data;
    },
    onSuccess: async (data, sourceId) => {
      setMessage({ tone: 'ok', text: data.message || `Model ${sourceId} retrained.` });
      await queryClient.invalidateQueries({ queryKey: ['ml-models'] });
    },
    onError: (error) => {
      setMessage({
        tone: 'error',
        text: getModelErrorMessage(error, 'Could not retrain the model.'),
      });
    },
    onSettled: () => setRetrainingId(null),
  });

  const handleRetrain = (sourceId: string) => {
    setMessage(null);
    setRetrainingId(sourceId);
    retrainMutation.mutate(sourceId);
  };

  if (modelsQuery.isLoading) {
    return <PageLoading label="Loading ML models" />;
  }

  if (modelsQuery.error) {
    return (
      <PageError message="Could not load ML models. Check that the anomaly detector is running." />
    );
  }

  const models = modelsQuery.data || [];

  return (
    <PageContainer>
      <PageHeader
        title="ML models"
        description="Anomaly detection models on disk, their baseline stats, and retraining. Refreshes every 30 seconds."
      >
        <button
          type="button"
          onClick={() => modelsQuery.refetch()}
          disabled={modelsQuery.isFetching}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98] disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${modelsQuery.isFetching ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </PageHeader>

      {message && (
        <p
          role={message.tone === 'error' ? 'alert' : 'status'}
          className={
            message.tone === 'error'
              ? 'mb-6 rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit'
              : 'mb-6 rounded-2xl border border-ok/20 bg-ok-soft px-4 py-3 text-sm text-ok'
          }
        >
          {message.text}
        </p>
      )}

      {models.length === 0 ? (
        <div className="motion-rise flex max-w-xl flex-col items-start rounded-3xl border border-dashed border-line-strong bg-surface px-6 py-10">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-overlay text-ink-secondary">
            <BrainCircuit className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold tracking-[-0.01em] text-ink">No models yet</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Models appear when quality scores flow through the pipeline, or when models are
            pre-trained.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {models.map((model) => (
            <li
              key={model.sourceId}
              className="motion-rise rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="break-all text-sm font-medium text-ink">{model.sourceId}</p>
                    <span
                      className={
                        model.loaded
                          ? 'rounded-full bg-ok-soft px-2.5 py-0.5 font-mono text-[11px] font-medium text-ok'
                          : 'rounded-full bg-overlay px-2.5 py-0.5 font-mono text-[11px] font-medium text-ink-secondary'
                      }
                    >
                      {model.loaded ? 'In memory' : 'On disk'}
                    </span>
                    {model.drift && (
                      <span className="rounded-full bg-warn-soft px-2.5 py-0.5 font-mono text-[11px] font-medium text-warn">
                        Drift detected
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-mono text-xs text-ink-muted">
                    Trained {model.trainedAt ? formatDateTime(model.trainedAt) : '—'} · Updated{' '}
                    {model.updatedAt ? formatDateTime(model.updatedAt) : '—'}
                  </p>
                </div>

                {canRetrain && (
                  <button
                    type="button"
                    onClick={() => handleRetrain(model.sourceId)}
                    disabled={retrainingId === model.sourceId}
                    aria-label={`Retrain ${model.sourceId}`}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-ink/15 bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98] disabled:opacity-60"
                  >
                    <RotateCw
                      className={`h-3.5 w-3.5 ${retrainingId === model.sourceId ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    {retrainingId === model.sourceId ? 'Retraining...' : 'Retrain'}
                  </button>
                )}
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <div className="rounded-2xl border border-line bg-canvas px-3 py-2.5">
                  <dt className="text-xs text-ink-muted">Quality mean</dt>
                  <dd className="mt-0.5 font-mono text-sm text-ink tabular-nums">
                    {formatNumber(model.qualityMean)}
                  </dd>
                </div>
                <div className="rounded-2xl border border-line bg-canvas px-3 py-2.5">
                  <dt className="text-xs text-ink-muted">Quality std</dt>
                  <dd className="mt-0.5 font-mono text-sm text-ink tabular-nums">
                    {formatNumber(model.qualityStd)}
                  </dd>
                </div>
                <div className="rounded-2xl border border-line bg-canvas px-3 py-2.5">
                  <dt className="text-xs text-ink-muted">Volume mean</dt>
                  <dd className="mt-0.5 font-mono text-sm text-ink tabular-nums">
                    {formatNumber(model.volumeMean, 1)}
                  </dd>
                </div>
                <div className="rounded-2xl border border-line bg-canvas px-3 py-2.5">
                  <dt className="text-xs text-ink-muted">Training points</dt>
                  <dd className="mt-0.5 font-mono text-sm text-ink tabular-nums">
                    {model.dataPoints ?? '—'}
                  </dd>
                </div>
                <div className="rounded-2xl border border-line bg-canvas px-3 py-2.5">
                  <dt className="text-xs text-ink-muted">History in memory</dt>
                  <dd className="mt-0.5 font-mono text-sm text-ink tabular-nums">
                    {model.historyPoints}
                  </dd>
                </div>
              </dl>

              {model.artifacts.length > 0 && (
                <p className="mt-3 font-mono text-xs text-ink-muted">
                  Files:{' '}
                  {model.artifacts
                    .map((artifact) => `${artifact.name} (${formatBytes(artifact.sizeBytes)})`)
                    .join(' · ')}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </PageContainer>
  );
}
