# Accounts, roles, and admin pages

## Sign-up and sign-in

- Sign up on `/register` with first name, last name, email, and a strong
  password (8+ characters with upper case, lower case, a number, and a symbol).
- **The first account on a new install becomes `ADMIN`.** Later accounts start
  as `VIEWER`. An admin can raise a role on `/settings/users`.
- In the local Docker stack `EMAIL_VERIFICATION_REQUIRED=false`, so new
  accounts can sign in at once and no email is sent. The gateway prints a
  warning in its log when email verification is off: any email address can
  sign in without a check. Use this only on a local or test install.
- Leave `EMAIL_VERIFICATION_REQUIRED=true` on a real server (the code default).
  New accounts then get a 24-hour verification link and cannot sign in until
  they open it. `/verify-email` verifies the token and can send a new link.
  Existing accounts were marked verified by the
  `20260225000000_email_verification` migration.
- Changing your email on the Account page: on a server with verification on,
  the account becomes unverified and a new link goes to the new email. Old
  links stop working, because a link belongs to the email it was sent to.
- Sign-in gives an access token (JWT, 24 hours) and a refresh token (7 days).
  The refresh token is tied to the current password hash, so it stops working
  after a password change or reset. The gateway reads the user row on each
  request, so a role change or a suspension takes effect at once. The browser
  also refreshes the profile on load, on tab focus, and every minute.

## Roles

- `VIEWER` can read.
- `EDITOR` can also change pipelines, connectors, and alert rules, resend
  failed alerts, and read the delivery log.
- `ADMIN` can delete pipelines, manage users, and read the audit log.

## Admin pages

Admins see two extra pages: **Users** (`/settings/users`) changes roles and
account status, and **Audit log** (`/settings/audit`) lists sign-ins and
changes to pipelines, alert rules, API keys, and users. Old audit rows are
deleted after `AUDIT_RETENTION_DAYS` (default 90).

## Password reset

**Forgot password** (`/forgot-password`) sends a 15-minute reset link by SMTP.
Locally the email appears in Mailpit at http://localhost:8025 when `SMTP_HOST`
is `mailpit` (the compose default). If you set `SMTP_HOST` to a real server
such as Gmail, the email goes to that inbox instead. Gateway email settings:
`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`, `SMTP_FROM`,
and `FRONTEND_URL`. For a real SMTP server set host, port, user,
pass, and from. Use `SMTP_SECURE=true` for port 465 (implicit TLS); port 587
uses STARTTLS with `SMTP_SECURE=false`.

## Rate limits

Rate limits are counted per IP address:

- Login allows 10 failed tries per 15 minutes. Successful sign-ins do not count.
- Signup allows 20 new accounts per hour.
- Password reset and verification-link requests allow 5 per 15 minutes.

On one shared network or behind a proxy, one user can use up the limit for
others with the same IP. That is fine for a local install. On a real server,
set Express `trust proxy` and the proxy headers so each client gets its own
count.

## API keys

API keys are created on the Account page, and can be rotated or revoked there.
Rotation gives a new secret and revokes the old key at once. Set
`INGESTION_REQUIRE_API_KEY=true` on the ingestion service to require the
`X-Api-Key` header on `/api/v1/ingest` and `/api/v1/ingest/batch`. Ingestion
checks the key through the Gateway (`GATEWAY_URL`, `INTERNAL_API_TOKEN`).

## Service tokens

The dashboard API REST routes and the WebSocket need a Gateway JWT (shared
`JWT_SECRET`). The alert service API routes require the
`x-alert-service-token` header (`ALERT_SERVICE_TOKEN`, required in production).

## Read-only share link

Users with the EDITOR or ADMIN role can click **Share view** on the Overview
page. This makes a read-only link (`/share?token=...`) that shows the overview
numbers and pipeline list without a login. The link is valid for 7 days. It can
read only the public overview endpoint; it cannot change data.
