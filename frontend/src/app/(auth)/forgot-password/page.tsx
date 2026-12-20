'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { getApiErrorMessage, forgotPassword } from '@/lib/gateway';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await forgotPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not start password reset. Check that the Gateway is running.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="motion-rise rounded-[32px] border border-line bg-surface p-7 shadow-sm sm:p-9">
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">Console</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-ink">Forgot password</h1>
      <p className="mt-2 text-sm text-ink-secondary">
        Enter your email. If the account exists, we send a reset link that works for 15 minutes.
      </p>

      {sent ? (
        <div className="mt-7 space-y-5">
          <p role="status" className="rounded-2xl border border-ok/20 bg-ok-soft px-4 py-3 text-sm text-ok">
            Check your inbox for the reset link. Locally, open Mailpit at port 8025.
          </p>
          <Link
            href="/login"
            className="inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-medium text-white transition-colors hover:bg-accent-strong"
          >
            Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
          <div>
            <label htmlFor="forgot-email" className="mb-1.5 block text-sm font-medium text-ink">
              Email
            </label>
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@company.com"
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
            {submitting ? 'Sending...' : 'Send reset link'}
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-ink-secondary">
        Remembered it?{' '}
        <Link href="/login" className="font-medium text-accent underline-offset-2 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
