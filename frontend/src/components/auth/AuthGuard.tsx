'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { fetchProfile } from '@/lib/gateway';
import { PageLoading } from '@/components/layout/Page';

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, isReady } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isReady && !user) {
      router.replace('/login');
    }
  }, [isReady, user, router]);

  // Read the current role from the server on load, on tab focus, and every
  // minute, so an admin role change shows up without a new sign-in.
  useEffect(() => {
    if (!isReady || !user) return;
    const refresh = () => {
      void fetchProfile().catch(() => {
        // A 401 clears the session in the gateway client.
      });
    };
    refresh();
    const timer = window.setInterval(refresh, 60000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isReady, user?.id]);

  if (!isReady || !user) {
    return <PageLoading label="Checking session" />;
  }

  return <>{children}</>;
}
