'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

export type PipelineSourceType = 'database' | 'api' | 'file' | 'stream' | 'webhook';

export interface PipelineFormValues {
  name: string;
  description: string;
  sourceType: PipelineSourceType;
  sourceConfig: Record<string, unknown>;
  status?: 'ACTIVE' | 'PAUSED';
}

interface PipelineFormProps {
  mode: 'create' | 'edit';
  initialName?: string;
  initialDescription?: string;
  initialSourceType?: PipelineSourceType;
  initialSourceConfig?: Record<string, unknown>;
  initialStatus?: 'ACTIVE' | 'PAUSED';
  submitting: boolean;
  error: string | null;
  cancelHref: string;
  onSubmit: (values: PipelineFormValues) => void;
}

const sourceTypes: PipelineSourceType[] = ['database', 'api', 'file', 'stream', 'webhook'];

const inputClass =
  'h-11 w-full rounded-full border border-line bg-canvas px-4 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted hover:border-ink/20 focus:border-accent/60';

export function PipelineForm({
  mode,
  initialName = '',
  initialDescription = '',
  initialSourceType = 'stream',
  initialSourceConfig = {},
  initialStatus = 'ACTIVE',
  submitting,
  error,
  cancelHref,
  onSubmit,
}: PipelineFormProps) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [sourceType, setSourceType] = useState<PipelineSourceType>(initialSourceType);
  const [sourceConfigText, setSourceConfigText] = useState(
    JSON.stringify(initialSourceConfig ?? {}, null, 2)
  );
  const [status, setStatus] = useState<'ACTIVE' | 'PAUSED'>(initialStatus);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError(null);

    const trimmedName = name.trim();
    if (mode === 'create' && !/^[a-z0-9-]+$/.test(trimmedName)) {
      setLocalError('Name must use lowercase letters, numbers, and hyphens only.');
      return;
    }

    let parsedConfig: unknown;
    try {
      parsedConfig = JSON.parse(sourceConfigText || '{}');
    } catch {
      setLocalError('Source config must be valid JSON.');
      return;
    }
    if (typeof parsedConfig !== 'object' || parsedConfig === null || Array.isArray(parsedConfig)) {
      setLocalError('Source config must be a JSON object, for example {"topic": "orders"}.');
      return;
    }

    onSubmit({
      name: trimmedName,
      description: description.trim(),
      sourceType,
      sourceConfig: parsedConfig as Record<string, unknown>,
      status: mode === 'edit' ? status : undefined,
    });
  };

  const shownError = localError || error;

  return (
    <form
      onSubmit={handleSubmit}
      className="motion-rise max-w-2xl space-y-5 rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-8"
      noValidate
    >
      <div>
        <label htmlFor="pipeline-name" className="mb-1.5 block text-sm font-medium text-ink">
          Name
        </label>
        <input
          id="pipeline-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          readOnly={mode === 'edit'}
          placeholder="orders-stream"
          className={cn(inputClass, 'font-mono', mode === 'edit' && 'opacity-70')}
        />
        <p className="mt-1.5 text-xs text-ink-muted">
          {mode === 'edit'
            ? 'The name is the source ID that events use, so it cannot be changed.'
            : 'Lowercase letters, numbers, and hyphens. This is the source ID events will use.'}
        </p>
      </div>

      <div>
        <label htmlFor="pipeline-description" className="mb-1.5 block text-sm font-medium text-ink">
          Description
        </label>
        <input
          id="pipeline-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="What this pipeline carries"
          className={inputClass}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pipeline-source-type" className="mb-1.5 block text-sm font-medium text-ink">
            Source type
          </label>
          <select
            id="pipeline-source-type"
            value={sourceType}
            onChange={(event) => setSourceType(event.target.value as PipelineSourceType)}
            disabled={mode === 'edit'}
            className={cn(inputClass, 'appearance-none', mode === 'edit' && 'opacity-70')}
          >
            {sourceTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        {mode === 'edit' && (
          <div>
            <label htmlFor="pipeline-status" className="mb-1.5 block text-sm font-medium text-ink">
              Status
            </label>
            <select
              id="pipeline-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as 'ACTIVE' | 'PAUSED')}
              className={cn(inputClass, 'appearance-none')}
            >
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
            </select>
          </div>
        )}
      </div>

      <div>
        <label htmlFor="pipeline-config" className="mb-1.5 block text-sm font-medium text-ink">
          Source config (JSON)
        </label>
        <textarea
          id="pipeline-config"
          value={sourceConfigText}
          onChange={(event) => setSourceConfigText(event.target.value)}
          rows={6}
          spellCheck={false}
          className="w-full rounded-2xl border border-line bg-canvas px-4 py-3 font-mono text-xs leading-relaxed text-ink outline-none transition-colors placeholder:text-ink-muted hover:border-ink/20 focus:border-accent/60"
        />
        <p className="mt-1.5 text-xs text-ink-muted">
          Connection details for this source. Stored as a JSON object.
        </p>
      </div>

      {shownError && (
        <p role="alert" className="rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit">
          {shownError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98] disabled:opacity-60"
        >
          {submitting ? 'Saving...' : mode === 'create' ? 'Create pipeline' : 'Save changes'}
        </button>
        <Link
          href={cancelHref}
          className="inline-flex h-11 items-center rounded-full border border-ink/15 bg-surface px-5 text-sm font-medium text-ink transition-colors hover:border-ink/30"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
