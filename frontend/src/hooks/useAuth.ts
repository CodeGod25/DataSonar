import { useSyncExternalStore } from 'react';
import { getStoredUser, subscribeAuth, type SessionUser } from '@/lib/gateway';

export interface AuthState {
  user: SessionUser | null;
  isReady: boolean;
}

let lastUser: SessionUser | null | undefined = undefined;
let lastSnapshot: AuthState = { user: null, isReady: true };

function getClientSnapshot(): AuthState {
  const user = getStoredUser();
  if (user !== lastUser) {
    lastUser = user;
    lastSnapshot = { user, isReady: true };
  }
  return lastSnapshot;
}

const serverSnapshot: AuthState = { user: null, isReady: false };

export function useAuth(): AuthState {
  return useSyncExternalStore(subscribeAuth, getClientSnapshot, () => serverSnapshot);
}

export function canEditPipelines(role: SessionUser['role'] | undefined): boolean {
  return role === 'ADMIN' || role === 'EDITOR';
}
