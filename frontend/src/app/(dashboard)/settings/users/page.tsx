'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { PageContainer, PageError, PageHeader, PageLoading } from '@/components/layout/Page';
import { useAuth } from '@/hooks/useAuth';
import {
  getApiErrorMessage,
  listUsers,
  updateUser,
  type AdminUser,
  type UserRole,
} from '@/lib/gateway';
import { formatDateTime } from '@/lib/utils';

const roles: UserRole[] = ['ADMIN', 'EDITOR', 'VIEWER'];
const statusOptions: Array<AdminUser['status']> = ['ACTIVE', 'SUSPENDED', 'INACTIVE'];

const selectClass =
  'h-9 rounded-full border border-line bg-canvas px-3 text-sm text-ink outline-none transition-colors hover:border-ink/20 focus:border-accent/60 disabled:opacity-60';

export default function UsersPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const usersQuery = useQuery({
    queryKey: ['admin-users'],
    queryFn: listUsers,
    retry: false,
    enabled: user?.role === 'ADMIN',
  });

  if (user?.role !== 'ADMIN') {
    return (
      <PageContainer>
        <PageHeader title="Users" description="Manage team roles and account status" />
        <p className="max-w-xl rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-ink-secondary">
          Only admins can view and change users.
        </p>
      </PageContainer>
    );
  }

  if (usersQuery.isLoading) {
    return <PageLoading label="Loading users" />;
  }

  if (usersQuery.error) {
    return <PageError message="Could not load users. Check that the Gateway is running." />;
  }

  const users = usersQuery.data || [];

  const handleUpdate = async (
    target: AdminUser,
    changes: { role?: UserRole; status?: AdminUser['status'] }
  ) => {
    setBusyId(target.id);
    setMessage(null);
    try {
      await updateUser(target.id, changes);
      await queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setMessage({ tone: 'ok', text: `Updated ${target.email}.` });
    } catch (err) {
      setMessage({ tone: 'error', text: getApiErrorMessage(err, 'Could not update user.') });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PageContainer>
      <PageHeader title="Users" description="Manage team roles and account status" />

      {message && (
        <p
          role={message.tone === 'error' ? 'alert' : 'status'}
          className={
            message.tone === 'error'
              ? 'mb-4 max-w-2xl rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit'
              : 'mb-4 max-w-2xl rounded-2xl border border-ok/20 bg-ok-soft px-4 py-3 text-sm text-ok'
          }
        >
          {message.text}
        </p>
      )}

      <div className="max-w-4xl space-y-3">
        {users.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-line-strong bg-surface px-6 py-10 text-center">
            <Users className="mx-auto h-5 w-5 text-ink-muted" aria-hidden="true" />
            <p className="mt-3 text-sm text-ink-secondary">No users yet</p>
          </div>
        ) : (
          users.map((item) => {
            const isSelf = item.id === user.id;
            const busy = busyId === item.id;
            return (
              <article
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-6"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    {item.firstName} {item.lastName}
                    {isSelf && (
                      <span className="ml-2 rounded-full bg-overlay px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                        You
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 break-all text-xs text-ink-secondary">{item.email}</p>
                  <p className="mt-1 font-mono text-xs text-ink-muted">
                    Joined {formatDateTime(item.createdAt)}
                    {item.lastLoginAt ? ` · Last login ${formatDateTime(item.lastLoginAt)}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="sr-only" htmlFor={`role-${item.id}`}>
                    Role for {item.email}
                  </label>
                  <select
                    id={`role-${item.id}`}
                    value={item.role}
                    disabled={isSelf || busy}
                    onChange={(event) =>
                      handleUpdate(item, { role: event.target.value as UserRole })
                    }
                    className={selectClass}
                  >
                    {roles.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>

                  <label className="sr-only" htmlFor={`status-${item.id}`}>
                    Status for {item.email}
                  </label>
                  <select
                    id={`status-${item.id}`}
                    value={item.status}
                    disabled={isSelf || busy}
                    onChange={(event) =>
                      handleUpdate(item, { status: event.target.value as AdminUser['status'] })
                    }
                    className={selectClass}
                  >
                    {statusOptions.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>
              </article>
            );
          })
        )}
      </div>
    </PageContainer>
  );
}
