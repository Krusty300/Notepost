# Deployment & release notes

This app runs as a standard Next.js 16 Node server with PostgreSQL 17. It does not require a special runtime or serverless-only features.

## Requirements

- Node.js 22+
- PostgreSQL 17 (a managed database is fine)
- npm 10+
- HTTPS termination at a reverse proxy or platform load balancer

## Environment variables

`lib/env.ts` validates these at server startup, so a bad deployment fails fast with a clear error.

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string, e.g. `postgresql://user:pass@host:5432/notes?schema=public` |
| `BETTER_AUTH_SECRET` | Yes | Generate with `npx auth secret`; must be at least 32 characters |
| `BETTER_AUTH_URL` | Yes | Public HTTPS origin, e.g. `https://notes.example.com` |
| `NEXT_PUBLIC_APP_URL` | Yes | Same public HTTPS origin as `BETTER_AUTH_URL` |
| `CRON_SECRET` | No | Long random secret (16+ characters) that enables scheduled backups; generate with `openssl rand -hex 32` |

If `CRON_SECRET` is unset, `/api/cron/backups` returns HTTP 503 and the Settings page reports that scheduled backups are not configured. Keep `.env` out of version control. `.env.example` is the only environment file tracked by Git.

## Production steps

```bash
npm ci
npm run db:generate
npm run db:migrate:deploy
npm run build
npm run start
```

For a process manager, run `npm run start` from the project directory. The default port is `3000`; override it with the platform's normal `PORT` environment variable if needed.

### Reverse proxy

Terminate TLS before the Node server and redirect all HTTP traffic to HTTPS. The app already emits `Strict-Transport-Security`, but browsers only honor it over HTTPS. Do not expose PostgreSQL or Adminer publicly.

Example nginx location block:

```nginx
location / {
  proxy_pass http://127.0.0.1:3000;
  proxy_http_version 1.1;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
}
```

## Health check

`GET /api/health` is unauthenticated and returns no user data:

```json
{
  "status": "ok",
  "database": "up",
  "uptime": 120,
  "timestamp": "2026-11-25T12:00:00.000Z"
}
```

If the database query fails, it returns HTTP 503 with `"status": "error"` and `"database": "down"`. Point your uptime monitor at this route.

## Security headers

`next.config.ts` applies these to every response:

- `Content-Security-Policy`
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy`
- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Resource-Policy: same-origin`
- `Strict-Transport-Security`

The CSP is a baseline that permits Next.js framework inline scripts and styles. A stricter nonce-based CSP requires every page to be dynamically rendered; that tradeoff is documented in the Next.js CSP guide and is intentionally not enabled here to preserve static landing/auth pages.

## Backups and recovery

- Users can export JSON or ZIP backups (including images) from **Settings → Data**, or save a snapshot from **Settings → Backups**.
- Stored snapshots include trashed notes and `deletedAt` metadata. Each account keeps at most 30 snapshots, including the newest 12 scheduled ones.
- **Settings → Backups** also shows whether scheduled backups are configured and lets users download or delete saved snapshots.
- Notes are soft-deleted into **/notes/trash**, where they can be restored or permanently deleted. Trashed notes keep their image references available.
- Meaningful title/content/tag edits create revisions. The latest 30 revisions are kept for 30 days and can be restored from the note detail **History** dialog. Restores create a revision first, so they are reversible.
- Unused image uploads can be cleaned up from **Settings → Image library**; uploads referenced by active notes, trashed notes, or revisions are retained.
- Imports show a preview with title-conflict resolution (`skip`, `update`, or `rename`) before anything changes.
- Also back up PostgreSQL itself with `pg_dump`; uploaded images, revisions, and saved snapshots live in the same database.
- Store backups outside the application host and test restores periodically.

### Scheduled backups

Set `CRON_SECRET` and call the cron endpoint from your scheduler, hosted cron service, or CI schedule. Both `GET` and `POST` are accepted:

```bash
curl -X POST https://notes.example.com/api/cron/backups \
  -H "Authorization: Bearer $CRON_SECRET"
```

The endpoint creates one scheduled snapshot per user and returns counts plus any per-user failures. Keep this route out of browsers and caches; it is authenticated only by the bearer secret.

## Dependency audit

`npm audit` reports zero vulnerabilities. The transitive `effect` advisory in Prisma 7 is resolved with a package override to `effect@3.22.5`; do not remove that override. Re-run `npm audit` after dependency upgrades and review advisories before using `npm audit fix --force`, which would downgrade Prisma to an incompatible major version.

## CI

`.github/workflows/ci.yml` runs the following on pushes to `main` and pull requests:

1. `npm ci`
2. Prisma client generation
3. ESLint
4. TypeScript typecheck
5. Vitest unit tests
6. Production build
7. Playwright E2E tests against a temporary PostgreSQL 17 service

Playwright failures upload traces and screenshots as a workflow artifact.
