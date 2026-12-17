'use client';

import { useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';

type Theme = 'light' | 'dark';

const STORAGE_KEY = 'datasonar-theme';
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function readTheme(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = (event: MediaQueryListEvent) => {
    try {
      if (localStorage.getItem(STORAGE_KEY)) return;
    } catch {
      // Storage can be blocked. Follow the system change for this page view.
    }
    document.documentElement.classList.toggle('dark', event.matches);
    emit();
  };

  media.addEventListener('change', onChange);
  return () => {
    listeners.delete(listener);
    media.removeEventListener('change', onChange);
  };
}

function getServerSnapshot(): Theme {
  return 'light';
}

export function ThemeToggle({ className }: { className?: string }) {
  const theme = useSyncExternalStore(subscribe, readTheme, getServerSnapshot);

  function toggle() {
    const next: Theme = readTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage can be blocked. The toggle still works for this page view.
    }
    emit();
  }

  const isDark = theme === 'dark';
  const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      aria-pressed={isDark}
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink-secondary transition-colors hover:border-ink/25 hover:text-ink active:scale-[0.98]',
        className
      )}
    >
      <Sun className="hidden h-[18px] w-[18px] dark:block" aria-hidden="true" />
      <Moon className="h-[18px] w-[18px] dark:hidden" aria-hidden="true" />
    </button>
  );
}
