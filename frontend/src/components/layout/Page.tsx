import React from 'react';
import { cn } from '@/lib/utils';

export function PageContainer({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('mx-auto w-full max-w-[1440px] px-4 py-7 sm:px-6 lg:px-10 lg:py-10', className)}>
      {children}
    </div>
  );
}

interface PageHeaderProps {
  title: string;
  description?: string;
  children?: React.ReactNode;
}

export function PageHeader({ title, description, children }: PageHeaderProps) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[34px]">
          {title}
        </h1>
        {description && <p className="mt-1.5 text-sm text-ink-secondary">{description}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-3">{children}</div>}
    </div>
  );
}

export function PageLoading({ label }: { label: string }) {
  return (
    <PageContainer>
      <div role="status" aria-busy="true" aria-label={label} className="animate-pulse">
        <span className="sr-only">{label}</span>
        <div className="h-8 w-44 rounded-full bg-raised" />
        <div className="mt-3 h-4 w-72 max-w-full rounded-full bg-raised" />

        <div className="mt-9 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="rounded-3xl border border-line bg-surface p-6">
              <div className="h-3 w-24 rounded-full bg-raised" />
              <div className="mt-5 h-9 w-28 rounded-full bg-raised" />
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-3xl border border-line bg-surface p-6 sm:p-7">
          <div className="h-4 w-32 rounded-full bg-raised" />
          <div className="mt-2.5 h-3 w-52 rounded-full bg-raised" />
          <div className="mt-6 h-64 w-full rounded-2xl bg-raised/60" />
        </div>
      </div>
    </PageContainer>
  );
}

export function PageError({ message }: { message: string }) {
  return (
    <PageContainer>
      <div className="motion-fade rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3.5 text-sm text-crit">
        {message}
      </div>
    </PageContainer>
  );
}
