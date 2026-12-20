'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { PageContainer, PageHeader } from '@/components/layout/Page';
import { PipelineForm, type PipelineFormValues } from '@/components/pipelines/PipelineForm';
import { canEditPipelines, useAuth } from '@/hooks/useAuth';
import { createPipeline, getApiErrorMessage } from '@/lib/gateway';

export default function NewPipelinePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (values: PipelineFormValues) => {
    setSubmitting(true);
    setError(null);
    try {
      const created = await createPipeline({
        name: values.name,
        description: values.description || undefined,
        sourceType: values.sourceType,
        sourceConfig: values.sourceConfig,
      });
      await queryClient.invalidateQueries({ queryKey: ['pipelines'] });
      router.push(`/pipelines/${created.id}`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not create pipeline.'));
      setSubmitting(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader title="New pipeline" description="Register a data source in the pipeline catalog" />

      {canEditPipelines(user?.role) ? (
        <PipelineForm
          mode="create"
          submitting={submitting}
          error={error}
          cancelHref="/pipelines"
          onSubmit={handleSubmit}
        />
      ) : (
        <div className="max-w-2xl rounded-2xl border border-line bg-surface px-5 py-4 text-sm text-ink-secondary">
          Your role can view pipelines but not create them. Ask an admin for the editor role.
        </div>
      )}
    </PageContainer>
  );
}
