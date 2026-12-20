'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PageContainer, PageHeader, PageLoading } from '@/components/layout/Page';
import { PipelineForm, type PipelineFormValues } from '@/components/pipelines/PipelineForm';
import { canEditPipelines, useAuth } from '@/hooks/useAuth';
import { getApiErrorMessage, getRegistryPipeline, updatePipeline } from '@/lib/gateway';

export default function EditPipelinePage() {
  const params = useParams();
  const id = params.id as string;
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    data: pipeline,
    isLoading,
    error: loadError,
  } = useQuery({
    queryKey: ['registry-pipeline', id],
    queryFn: () => getRegistryPipeline(id),
    retry: false,
    enabled: Boolean(id) && canEditPipelines(user?.role),
  });

  if (!canEditPipelines(user?.role)) {
    return (
      <PageContainer>
        <PageHeader title="Edit pipeline" />
        <div className="max-w-2xl rounded-2xl border border-line bg-surface px-5 py-4 text-sm text-ink-secondary">
          Your role can view pipelines but not edit them. Ask an admin for the editor role.
        </div>
      </PageContainer>
    );
  }

  if (isLoading) {
    return <PageLoading label="Loading pipeline" />;
  }

  if (loadError || !pipeline) {
    return (
      <PageContainer>
        <PageHeader title="Edit pipeline" />
        <div className="max-w-2xl rounded-2xl border border-crit/20 bg-crit-soft px-5 py-4 text-sm text-crit">
          {getApiErrorMessage(loadError, 'Could not load this pipeline from the registry.')}
        </div>
      </PageContainer>
    );
  }

  const handleSubmit = async (values: PipelineFormValues) => {
    setSubmitting(true);
    setError(null);
    try {
      await updatePipeline(id, {
        description: values.description,
        sourceConfig: values.sourceConfig,
        status: values.status,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['pipelines'] }),
        queryClient.invalidateQueries({ queryKey: ['pipelines', id] }),
        queryClient.invalidateQueries({ queryKey: ['registry-pipeline', id] }),
      ]);
      router.push(`/pipelines/${id}`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not update pipeline.'));
      setSubmitting(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader title="Edit pipeline" description={pipeline.name} />
      <PipelineForm
        mode="edit"
        initialName={pipeline.name}
        initialDescription={pipeline.description || ''}
        initialSourceType={pipeline.sourceType as PipelineFormValues['sourceType']}
        initialSourceConfig={pipeline.sourceConfig || {}}
        initialStatus={pipeline.status === 'PAUSED' ? 'PAUSED' : 'ACTIVE'}
        submitting={submitting}
        error={error}
        cancelHref={`/pipelines/${id}`}
        onSubmit={handleSubmit}
      />
    </PageContainer>
  );
}
