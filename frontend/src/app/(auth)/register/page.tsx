'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getApiErrorMessage, registerUser } from '@/lib/gateway';

export default function RegisterPage() {
  const router = useRouter();
  const [created, setCreated] = useState<{ email: string; verificationSent: boolean } | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await registerUser({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
      });
      setCreated({ email: result.user.email, verificationSent: result.verificationSent });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not create the account. Check that the Gateway is running.'));
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'h-11 w-full rounded-full border border-line bg-canvas px-4 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted hover:border-ink/20 focus:border-accent/60';

  if (created && !created.verificationSent) {
    return (
      <div className="motion-rise rounded-[32px] border border-line bg-surface p-7 shadow-sm sm:p-9">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">Console</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-ink">Your account is ready</h1>
        <p className="mt-2 text-sm text-ink-secondary">
          The account for <span className="font-medium text-ink">{created.email}</span> is active.
          You can sign in now. The first account on a new install gets the ADMIN role.
        </p>
        <div className="mt-7">
          <Link
            href="/login"
            className="inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-medium text-white transition-colors hover:bg-accent-strong"
          >
            Go to sign in
          </Link>
        </div>
      </div>
    );
  }

  if (created) {
    return (
      <div className="motion-rise rounded-[32px] border border-line bg-surface p-7 shadow-sm sm:p-9">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">Console</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-ink">Check your email</h1>
        <p className="mt-2 text-sm text-ink-secondary">
          We sent a verification link to <span className="font-medium text-ink">{created.email}</span>.
          Open the link to activate the account, then sign in. Locally, open Mailpit at port 8025.
        </p>
        <div className="mt-7 space-y-5">
          <Link
            href={`/verify-email?email=${encodeURIComponent(created.email)}`}
            className="inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-medium text-white transition-colors hover:bg-accent-strong"
          >
            Resend verification email
          </Link>
          <p className="text-center text-sm text-ink-secondary">
            <Link href="/login" className="font-medium text-accent underline-offset-2 hover:underline">
              Go to sign in
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="motion-rise rounded-[32px] border border-line bg-surface p-7 shadow-sm sm:p-9">
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">Console</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-ink">Create an account</h1>
      <p className="mt-2 text-sm text-ink-secondary">
        The first account on a new install becomes an admin. Later accounts start with view access.
      </p>

      <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="firstName" className="mb-1.5 block text-sm font-medium text-ink">
              First name
            </label>
            <input
              id="firstName"
              required
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="lastName" className="mb-1.5 block text-sm font-medium text-ink">
              Last name
            </label>
            <input
              id="lastName"
              required
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-ink">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@company.com"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-ink">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={inputClass}
          />
          <p className="mt-1.5 text-xs text-ink-muted">
            At least 8 characters, with uppercase, lowercase, a number, and a symbol.
          </p>
        </div>

        <div>
          <label htmlFor="confirmPassword" className="mb-1.5 block text-sm font-medium text-ink">
            Confirm password
          </label>
          <input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            className={inputClass}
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
          {submitting ? 'Creating account...' : 'Create account'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-ink-secondary">
        Already have an account?{' '}
        <Link href="/login" className="font-medium text-accent underline-offset-2 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
