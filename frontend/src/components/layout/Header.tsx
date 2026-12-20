'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import { useRealtimeAlerts } from '@/hooks/useRealtimeAlerts';
import { useUiStore } from '@/store/uiStore';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { cn } from '@/lib/utils';
import { Bell, ChevronDown, Menu } from 'lucide-react';

const environments = ['Prod-Cluster-01', 'Staging'];

export function Header() {
  const { alerts, connected } = useRealtimeAlerts();
  const { user } = useAuth();
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const [environment, setEnvironment] = useState(environments[0]);
  const recentAlertsCount = alerts.length;
  const initials = user
    ? `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase()
    : '';

  return (
    <header className="fixed inset-x-0 top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-line bg-canvas/85 px-4 backdrop-blur-md lg:left-64 lg:px-8">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label="Open navigation"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-raised hover:text-ink lg:hidden"
        >
          <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>

        <div className="relative">
          <label htmlFor="environment" className="sr-only">
            Environment
          </label>
          <select
            id="environment"
            value={environment}
            onChange={(event) => setEnvironment(event.target.value)}
            className="h-9 appearance-none rounded-full border border-line bg-surface pl-3.5 pr-8 text-xs font-medium text-ink-secondary transition-colors hover:border-ink/25 hover:text-ink focus:text-ink"
          >
            {environments.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        <span className="inline-flex items-center gap-2 text-xs text-ink-secondary">
          <span
            className={cn(
              'relative flex h-1.5 w-1.5 rounded-full',
              connected ? 'bg-ok' : 'bg-ink-muted'
            )}
          >
            {connected && (
              <span className="absolute -inset-1 rounded-full border border-ok/40" aria-hidden="true" />
            )}
          </span>
          {connected ? 'Live' : 'Polling'}
        </span>

        <ThemeToggle className="ml-1 h-9 w-9" />

        <Link
          href="/anomalies"
          className="relative ml-1 flex h-9 w-9 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-raised hover:text-ink"
          aria-label="Anomalies"
        >
          <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
          {recentAlertsCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-canvas bg-accent px-1 font-mono text-[10px] font-medium leading-none text-white tabular-nums">
              {recentAlertsCount > 99 ? '99+' : recentAlertsCount}
            </span>
          )}
        </Link>

        {user ? (
          <Link
            href="/account"
            aria-label="Account"
            title={`${user.firstName} ${user.lastName} (${user.role})`}
            className="ml-1 flex h-9 w-9 items-center justify-center rounded-full bg-raised text-xs font-semibold text-ink transition-colors hover:bg-overlay"
          >
            {initials}
          </Link>
        ) : (
          <Link
            href="/login"
            className="ml-1 inline-flex h-9 items-center rounded-full border border-ink/15 bg-surface px-4 text-xs font-medium text-ink transition-colors hover:border-ink/30"
          >
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}
