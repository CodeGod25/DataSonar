'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUiStore } from '@/store/uiStore';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import {
  type LucideIcon,
  ArrowLeft,
  BellRing,
  BrainCircuit,
  Download,
  GitBranch,
  History,
  Inbox,
  LayoutDashboard,
  ScrollText,
  Settings,
  Upload,
  Users,
  X,
} from 'lucide-react';

const navGroups = [
  {
    label: 'Monitor',
    items: [
      { name: 'Overview', href: '/overview', icon: LayoutDashboard },
      { name: 'Pipelines', href: '/pipelines', icon: GitBranch },
      { name: 'Anomalies', href: '/anomalies', icon: BellRing },
      { name: 'Upload CSV', href: '/upload', icon: Upload },
      { name: 'Dead letter', href: '/dlq', icon: Inbox },
    ],
  },
  {
    label: 'Configure',
    items: [
      { name: 'Alert rules', href: '/settings/alerts', icon: Settings },
      { name: 'Delivery log', href: '/settings/deliveries', icon: History },
      { name: 'ML models', href: '/ml', icon: BrainCircuit },
    ],
  },
];

function SonarMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="6.5" cy="12" r="2" fill="currentColor" />
      <path
        d="M11 8.5a5 5 0 0 1 0 7"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M14.8 6a8.6 8.6 0 0 1 0 12"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

const adminGroup = {
  label: 'Admin',
  items: [
    { name: 'Users', href: '/settings/users', icon: Users },
    { name: 'Audit log', href: '/settings/audit', icon: ScrollText },
  ],
};

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const visibleGroups = user?.role === 'ADMIN' ? [...navGroups, adminGroup] : navGroups;

  return (
    <>
      <div className="flex items-center justify-between px-2 pb-7 pt-1">
        <Link
          href="/overview"
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-full"
        >
          <SonarMark className="h-7 w-7 text-accent" />
          <span className="text-[19px] font-semibold leading-none tracking-[-0.02em] text-ink">
            DataSonar
          </span>
        </Link>
        {onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Close navigation"
            className="flex h-8 w-8 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-raised hover:text-ink lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col overflow-y-auto">
        <nav className="flex flex-col gap-5" aria-label="Main navigation">
          {visibleGroups.map((group) => (
            <div key={group.label}>
              <p className="mb-2 px-3.5 text-xs font-medium text-ink-muted">{group.label}</p>
              <div className="flex flex-col gap-1">
                {group.items.map((item) => {
                  const isActive =
                    pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon as LucideIcon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        'flex h-10 items-center gap-3 rounded-full px-3.5 text-sm transition-colors active:scale-[0.98]',
                        isActive
                          ? 'bg-raised font-medium text-ink'
                          : 'text-ink-secondary hover:bg-raised/70 hover:text-ink'
                      )}
                    >
                      <Icon
                        className={cn(
                          'h-[18px] w-[18px] shrink-0',
                          isActive ? 'text-accent' : 'text-ink-muted'
                        )}
                        aria-hidden="true"
                      />
                      <span>{item.name}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <a
          href="/downloads/DataSonar-Local.zip"
          download
          onClick={onNavigate}
          className="mt-auto flex h-10 items-center gap-3 rounded-full px-3.5 text-sm text-ink-secondary transition-colors hover:bg-raised/70 hover:text-ink"
        >
          <Download className="h-[18px] w-[18px] shrink-0 text-ink-muted" aria-hidden="true" />
          Download local app
        </a>

        <Link
          href="/"
          onClick={onNavigate}
          className="mt-2 flex h-10 items-center gap-3 rounded-full px-3.5 text-sm text-ink-secondary transition-colors hover:bg-raised/70 hover:text-ink"
        >
          <ArrowLeft className="h-[18px] w-[18px] shrink-0 text-ink-muted" aria-hidden="true" />
          Back to site
        </Link>
      </div>
    </>
  );
}

export function Sidebar() {
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const setSidebarOpen = useUiStore((state) => state.setSidebarOpen);

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line bg-surface px-4 py-5 lg:flex">
        <SidebarContent />
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="motion-scrim absolute inset-0 bg-black/50"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="motion-drawer absolute inset-y-0 left-0 flex w-64 flex-col border-r border-line bg-surface px-4 py-5">
            <SidebarContent onNavigate={() => setSidebarOpen(false)} />
          </aside>
        </div>
      )}
    </>
  );
}
