'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { getApiErrorMessage, resetPassword } from '@/lib/gateway';

export default function ResetPasswordPage() {
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setToken(params.get('token') || '');
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!token) {
      setError('This reset link is missing a token.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword(token, newPassword);
      setDone(true);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not reset the password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="motion-rise rounded-[32px] border border-line bg-surface p-7 shadow-sm sm:p-9">
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">Console</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-ink">Set a new password</h1>

      {done ? (
        <div className="mt-7 space-y-5">
          <p role="status" className="rounded-2xl border border-ok/20 bg-ok-soft px-4 py-3 text-sm text-ok">
            Password updated. You can sign in now.
          </p>
          <Link
            href="/login"
            className="inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-medium text-white transition-colors hover:bg-accent-strong"
          >
            Go to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
          {!token && (
            <p className="rounded-2xl border border-line bg-canvas px-4 py-3 text-sm text-ink-secondary">
              Open the reset link from your email to fill the token.
            </p>
          )}
          <div>
            <label htmlFor="reset-password" className="mb-1.5 block text-sm font-medium text-ink">
              New password
            </label>
            <input
              id="reset-password"
              type="password"
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="h-11 w-full rounded-full border border-line bg-canvas px-4 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted hover:border-ink/20 focus:border-accent/60"
            />
          </div>
          <div>
            <label htmlFor="reset-confirm" className="mb-1.5 block text-sm font-medium text-ink">
              Confirm new password
            </label>
            <input
              id="reset-confirm"
              type="password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="h-11 w-full rounded-full border border-line bg-canvas px-4 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted hover:border-ink/20 focus:border-accent/60"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-11 w-full items-center justify-center rounded-full bg-accent px-5 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98] disabled:opacity-60"
          >
            {submitting ? 'Updating...' : 'Update password'}
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-ink-secondary">
        <Link href="/login" className="font-medium text-accent underline-offset-2 hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
