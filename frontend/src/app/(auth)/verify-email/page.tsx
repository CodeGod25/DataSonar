'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { getApiErrorMessage, resendVerification, verifyEmailToken } from '@/lib/gateway';

type VerifyState = 'idle' | 'verifying' | 'verified' | 'error';

export default function VerifyEmailPage() {
  const [state, setState] = useState<VerifyState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(
    null
  );
  const startedRef = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextToken = params.get('token') || '';
    const nextEmail = params.get('email') || '';
    setToken(nextToken);
    setEmail(nextEmail);

    if (!nextToken || startedRef.current) return;
    startedRef.current = true;
    setState('verifying');
    verifyEmailToken(nextToken)
      .then(() => setState('verified'))
      .catch((err) => {
        setState('error');
        setError(getApiErrorMessage(err, 'This verification link is not valid or has expired.'));
      });
  }, []);

  const handleResend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setResendMessage(null);
    setResending(true);
    try {
      await resendVerification(email.trim());
      setResendMessage({
        tone: 'ok',
        text: 'If this email needs verification, a new link is on its way. Locally, open Mailpit at port 8025.',
      });
    } catch (err) {
      setResendMessage({
        tone: 'error',
        text: getApiErrorMessage(err, 'Could not send the verification email.'),
      });
    } finally {
      setResending(false);
    }
  };

  const inputClass =
    'h-11 w-full rounded-full border border-line bg-canvas px-4 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted hover:border-ink/20 focus:border-accent/60';

  return (
    <div className="motion-rise rounded-[32px] border border-line bg-surface p-7 shadow-sm sm:p-9">
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">Console</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-ink">Verify your email</h1>

      {state === 'verifying' && (
        <p role="status" className="mt-7 rounded-2xl border border-line bg-canvas px-4 py-3 text-sm text-ink-secondary">
          Checking your verification link...
        </p>
      )}

      {state === 'verified' && (
        <div className="mt-7 space-y-5">
          <p role="status" className="rounded-2xl border border-ok/20 bg-ok-soft px-4 py-3 text-sm text-ok">
            Email verified. You can sign in now.
          </p>
          <Link
            href="/login"
            className="inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-medium text-white transition-colors hover:bg-accent-strong"
          >
            Go to sign in
          </Link>
        </div>
      )}

      {state === 'error' && (
        <p role="alert" className="mt-7 rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit">
          {error}
        </p>
      )}

      {state !== 'verified' && (
        <form onSubmit={handleResend} className="mt-7 space-y-4" noValidate>
          <p className="text-sm text-ink-secondary">
            Need a new link? Enter your email and we send another verification message. The link
            works for 24 hours.
          </p>
          <div>
            <label htmlFor="verify-email" className="mb-1.5 block text-sm font-medium text-ink">
              Email
            </label>
            <input
              id="verify-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@company.com"
              className={inputClass}
            />
          </div>

          {resendMessage && (
            <p
              role={resendMessage.tone === 'error' ? 'alert' : 'status'}
              className={
                resendMessage.tone === 'error'
                  ? 'rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit'
                  : 'rounded-2xl border border-ok/20 bg-ok-soft px-4 py-3 text-sm text-ok'
              }
            >
              {resendMessage.text}
            </p>
          )}

          <button
            type="submit"
            disabled={resending}
            className="inline-flex h-11 w-full items-center justify-center rounded-full bg-accent px-5 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98] disabled:opacity-60"
          >
            {resending ? 'Sending...' : 'Send verification link'}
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
