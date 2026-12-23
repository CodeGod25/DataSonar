'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, LogOut } from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layout/Page';
import { useAuth } from '@/hooks/useAuth';
import {
  changePassword,
  clearSession,
  createApiKey,
  getApiErrorMessage,
  listApiKeys,
  revokeApiKey,
  rotateApiKey,
  updateProfile,
  type ApiKeyItem,
  type CreatedApiKey,
  type SessionUser,
} from '@/lib/gateway';
import { formatDate } from '@/lib/utils';

const inputClass =
  'h-11 w-full rounded-full border border-line bg-canvas px-4 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted hover:border-ink/20 focus:border-accent/60 disabled:opacity-70';

const scopes = ['read', 'write', 'admin'] as const;

export default function AccountPage() {
  const { user } = useAuth();
  if (!user) return null;
  return <AccountContent user={user} />;
}

function AccountContent({ user }: { user: SessionUser }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  // Profile
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [email, setEmail] = useState(user.email);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const handleProfileSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileSaving(true);
    setProfileMessage(null);
    try {
      const result = await updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
      });
      setProfileMessage({
        tone: 'ok',
        text: result.verificationSent
          ? 'Profile saved. Open the verification link sent to your new email before you sign in again.'
          : result.message || 'Profile saved.',
      });
    } catch (err) {
      setProfileMessage({ tone: 'error', text: getApiErrorMessage(err, 'Could not save profile.') });
    } finally {
      setProfileSaving(false);
    }
  };

  // Password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const handlePasswordChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordMessage(null);
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ tone: 'error', text: 'New passwords do not match.' });
      return;
    }
    setPasswordSaving(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage({ tone: 'ok', text: 'Password changed.' });
    } catch (err) {
      setPasswordMessage({ tone: 'error', text: getApiErrorMessage(err, 'Could not change password.') });
    } finally {
      setPasswordSaving(false);
    }
  };

  // API keys
  const keysQuery = useQuery({ queryKey: ['api-keys'], queryFn: listApiKeys, retry: false });
  const [keyName, setKeyName] = useState('');
  const [selectedScopes, setSelectedScopes] = useState<string[]>(['read']);
  const [keyCreating, setKeyCreating] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [createdKey, setCreatedKey] = useState<CreatedApiKey | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [rotatingId, setRotatingId] = useState<string | null>(null);

  const toggleScope = (scope: string) => {
    setSelectedScopes((current) =>
      current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope]
    );
  };

  const handleCreateKey = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setKeyError(null);
    if (!keyName.trim()) {
      setKeyError('Enter a name for the key.');
      return;
    }
    if (selectedScopes.length === 0) {
      setKeyError('Choose at least one scope.');
      return;
    }
    setKeyCreating(true);
    try {
      const created = await createApiKey({ name: keyName.trim(), scopes: selectedScopes });
      setCreatedKey(created);
      setKeyName('');
      await queryClient.invalidateQueries({ queryKey: ['api-keys'] });
    } catch (err) {
      setKeyError(getApiErrorMessage(err, 'Could not create API key.'));
    } finally {
      setKeyCreating(false);
    }
  };

  const handleRotateKey = async (keyId: string) => {
    setKeyError(null);
    setRotatingId(keyId);
    try {
      const rotated = await rotateApiKey(keyId);
      setCreatedKey(rotated);
      await queryClient.invalidateQueries({ queryKey: ['api-keys'] });
    } catch (err) {
      setKeyError(getApiErrorMessage(err, 'Could not rotate API key.'));
    } finally {
      setRotatingId(null);
    }
  };

  const handleRevokeKey = async (keyId: string) => {
    setKeyError(null);
    setRevokingId(keyId);
    try {
      await revokeApiKey(keyId);
      await queryClient.invalidateQueries({ queryKey: ['api-keys'] });
    } catch (err) {
      setKeyError(getApiErrorMessage(err, 'Could not revoke API key.'));
    } finally {
      setRevokingId(null);
    }
  };

  const handleSignOut = () => {
    clearSession();
    router.replace('/login');
  };

  const keys = keysQuery.data || [];

  return (
    <PageContainer>
      <PageHeader title="Account" description="Profile, password, and API keys">
        <button
          type="button"
          onClick={handleSignOut}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-ink/15 bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98]"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign out
        </button>
      </PageHeader>

      <div className="max-w-2xl space-y-4">
        <section className="motion-rise rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold tracking-[-0.01em] text-ink">Profile</h2>
            <span className="rounded-full bg-overlay px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide text-ink-secondary">
              {user.role}
            </span>
          </div>
          <form onSubmit={handleProfileSave} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="account-first-name" className="mb-1.5 block text-sm font-medium text-ink">
                  First name
                </label>
                <input
                  id="account-first-name"
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                  required
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="account-last-name" className="mb-1.5 block text-sm font-medium text-ink">
                  Last name
                </label>
                <input
                  id="account-last-name"
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                  required
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label htmlFor="account-email" className="mb-1.5 block text-sm font-medium text-ink">
                Email
              </label>
              <input
                id="account-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                className={inputClass}
              />
              <p className="mt-1.5 text-xs text-ink-muted">
                If you change this email on a server with email verification on, you must open the new link before your next sign-in.
              </p>
            </div>
            {profileMessage && (
              <p
                role={profileMessage.tone === 'error' ? 'alert' : 'status'}
                className={
                  profileMessage.tone === 'error'
                    ? 'rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit'
                    : 'rounded-2xl border border-ok/20 bg-ok-soft px-4 py-3 text-sm text-ok'
                }
              >
                {profileMessage.text}
              </p>
            )}
            <button
              type="submit"
              disabled={profileSaving}
              className="inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98] disabled:opacity-60"
            >
              {profileSaving ? 'Saving...' : 'Save profile'}
            </button>
          </form>
        </section>

        <section className="motion-rise rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-7">
          <h2 className="text-lg font-semibold tracking-[-0.01em] text-ink">Change password</h2>
          <form onSubmit={handlePasswordChange} className="mt-5 space-y-4">
            <div>
              <label htmlFor="account-current-password" className="mb-1.5 block text-sm font-medium text-ink">
                Current password
              </label>
              <input
                id="account-current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                required
                className={inputClass}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="account-new-password" className="mb-1.5 block text-sm font-medium text-ink">
                  New password
                </label>
                <input
                  id="account-new-password"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="account-confirm-password" className="mb-1.5 block text-sm font-medium text-ink">
                  Confirm new password
                </label>
                <input
                  id="account-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                  className={inputClass}
                />
              </div>
            </div>
            {passwordMessage && (
              <p
                role={passwordMessage.tone === 'error' ? 'alert' : 'status'}
                className={
                  passwordMessage.tone === 'error'
                    ? 'rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit'
                    : 'rounded-2xl border border-ok/20 bg-ok-soft px-4 py-3 text-sm text-ok'
                }
              >
                {passwordMessage.text}
              </p>
            )}
            <button
              type="submit"
              disabled={passwordSaving}
              className="inline-flex h-11 items-center rounded-full border border-ink/15 bg-surface px-6 text-sm font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98] disabled:opacity-60"
            >
              {passwordSaving ? 'Updating...' : 'Update password'}
            </button>
          </form>
        </section>

        <section className="motion-rise rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold tracking-[-0.01em] text-ink">API keys</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Keys for programmatic access. Each raw key is shown one time.
              </p>
            </div>
            <KeyRound className="h-5 w-5 text-ink-muted" aria-hidden="true" />
          </div>

          <form onSubmit={handleCreateKey} className="mt-5 space-y-4 rounded-2xl border border-line bg-canvas p-4">
            <div>
              <label htmlFor="api-key-name" className="mb-1.5 block text-sm font-medium text-ink">
                Key name
              </label>
              <input
                id="api-key-name"
                value={keyName}
                onChange={(event) => setKeyName(event.target.value)}
                placeholder="CI ingest key"
                className={inputClass}
              />
            </div>
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-ink">Scopes</legend>
              <div className="flex flex-wrap gap-2">
                {scopes.map((scope) => {
                  const active = selectedScopes.includes(scope);
                  return (
                    <button
                      key={scope}
                      type="button"
                      onClick={() => toggleScope(scope)}
                      aria-pressed={active}
                      className={
                        active
                          ? 'inline-flex h-9 items-center rounded-full border border-accent/40 bg-accent-soft px-4 font-mono text-xs text-accent'
                          : 'inline-flex h-9 items-center rounded-full border border-line bg-surface px-4 font-mono text-xs text-ink-secondary hover:border-ink/25'
                      }
                    >
                      {scope}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            {keyError && (
              <p role="alert" className="rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit">
                {keyError}
              </p>
            )}
            <button
              type="submit"
              disabled={keyCreating}
              className="inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98] disabled:opacity-60"
            >
              {keyCreating ? 'Creating...' : 'Create API key'}
            </button>
          </form>

          {createdKey && (
            <div className="mt-4 rounded-2xl border border-accent/30 bg-accent-soft p-4">
              <p className="text-sm font-medium text-ink">Copy this key now</p>
              <p className="mt-1 text-xs text-ink-secondary">
                The key is shown only once. Store it in a secrets manager.
              </p>
              <code className="mt-3 block break-all rounded-xl border border-line bg-surface px-3 py-2 font-mono text-xs text-ink">
                {createdKey.rawKey}
              </code>
              <button
                type="button"
                onClick={() => setCreatedKey(null)}
                className="mt-3 inline-flex h-9 items-center rounded-full border border-ink/15 bg-surface px-4 text-xs font-medium text-ink hover:border-ink/30"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="mt-5">
            {keysQuery.isLoading ? (
              <p className="text-sm text-ink-muted">Loading keys...</p>
            ) : keysQuery.error ? (
              <p role="alert" className="rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit">
                {getApiErrorMessage(keysQuery.error, 'Could not load API keys.')}
              </p>
            ) : keys.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-line-strong bg-canvas px-4 py-6 text-center text-sm text-ink-muted">
                No API keys yet
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {keys.map((key: ApiKeyItem) => (
                  <li key={key.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{key.name}</p>
                      <p className="mt-0.5 font-mono text-xs text-ink-muted">
                        {key.prefix}... · {key.scopes.join(', ')} · {formatDate(key.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={
                          key.isActive
                            ? 'rounded-full bg-ok-soft px-2.5 py-1 text-xs font-medium text-ok'
                            : 'rounded-full bg-overlay px-2.5 py-1 text-xs font-medium text-ink-muted'
                        }
                      >
                        {key.isActive ? 'Active' : 'Revoked'}
                      </span>
                      {key.isActive && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleRotateKey(key.id)}
                            disabled={rotatingId === key.id}
                            className="inline-flex h-8 items-center rounded-full border border-ink/15 px-3 text-xs font-medium text-ink transition-colors hover:border-ink/30 disabled:opacity-60"
                          >
                            {rotatingId === key.id ? 'Rotating...' : 'Rotate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRevokeKey(key.id)}
                            disabled={revokingId === key.id}
                            className="inline-flex h-8 items-center rounded-full border border-crit/30 px-3 text-xs font-medium text-crit transition-colors hover:bg-crit-soft disabled:opacity-60"
                          >
                            {revokingId === key.id ? 'Revoking...' : 'Revoke'}
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </PageContainer>
  );
}
