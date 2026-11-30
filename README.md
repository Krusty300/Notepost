# Notepost

Notepost is a free, full-stack workspace for **notes, tasks, and reminders**, built with:

- **Next.js 16** (App Router) + **React 19** + **TypeScript**
- **Tailwind CSS 4** and **Bricolage Grotesque**
- **Better Auth** for email/password sign-up, sign-in, and sessions
- **Prisma 7** with **PostgreSQL 17** running in Docker Desktop
- **Zod** for server-side validation
- **Vitest** and **Playwright** for unit, component, and browser coverage

The app has one calm surface: capture quickly, add structure only when it helps, then find the thought again through six views, search, filters, and reminders.

## Highlights

### Capture and edit

- One side-panel editor handles **new notes, existing notes, and editing** on soft navigation; `/notes/new` and `/notes/:id/edit` remain real full pages for hard loads and deep links
- Local-first autosave with draft recovery, offline/conflict/error states, serialized saves, and ~750 ms debounced server writes; opening a panel never creates an empty database note
- Explicit **Add note** / **Save changes** closes only the panel variant after a confirmed save; autosave never navigates away or closes the panel
- Optimistic concurrency with `expectedUpdatedAt`; a 409 conflict offers **Reload** or **Overwrite**
- Flushes pending edits on close, route changes, blur, pagehide, beforeunload, popstate, and visibility changes
- Markdown **Write / Preview / Split** modes, GFM tables, task lists, code blocks, `/` slash commands, templates, and a formatting toolbar
- Word count above the editor (`179 words · 1,336/20,000`); wide screens show metadata and content side by side with independent scrolling, while mobile stacks them without horizontal overflow
- User-scoped image uploads from the editor by button, paste, or drag/drop, with staged removals that are unlinked after save
- Browser reminders while the tab is open, with optional server-side email/webhook delivery through a cron endpoint

### Organize and find

- Notes, tasks, and reminders share one editor and API; reserved property tags stay out of ordinary tag chips, filters, badges, and inputs
- Task forms edit status, priority, due date, recurrence, and snooze presets; task completion streaks and totals appear in note detail
- Reminder agenda groups overdue and due-soon notes, advances recurrence on completion, and keeps quick **Snooze 1 day** in note detail
- Six workspace views backed by shared filters and sorting: **List, Board, Calendar, Table, Tasks, and Reminders**
- View-specific grouping, density, and card fields; up to 50 saved views per account; keyboard `V` chords and command-palette view switching
- Rich note cards with image covers, badge rows, clipped Markdown excerpts, and compact action footers; dense List cards use a fixed cover height and one-line titles
- Title-anchored hover/focus previews in Tasks and Reminders with cover images, metadata, excerpts, and **Open full note** links
- Board cards have a complementary property inspector; table and calendar controls remain inline
- Pinning, notebooks, comma-separated ordinary tags, server-side search, cursor pagination, and a shared accessible combobox with one clear option per group
- `Ctrl/Cmd + K` command palette for actions, kind-specific quick drafts, filters, tags, templates, saved views, and note search
- Row-virtualized notes grid with responsive 1/2/3/4 columns, lazy-loaded note/preview/Markdown images, and 320px-safe layouts

### Share, recover, and operate

- Tokenized public share links with optional expiry, rotation, and revocation; `/notes/:id/preview?token=...` serves token-scoped images, while the same route is owner-only without a token
- Dedicated note detail view with rendered Markdown, pin/edit/preview/share/copy/download actions, trash confirmation, history, and quick property changes
- Soft-deleted notes in `/notes/trash` with restore, permanent delete, and empty-trash; trashed notes keep their image references available
- Revision history for meaningful edits with Markdown previews, 30-version/30-day retention, and reversible restores
- JSON and ZIP backups that include uploaded images and remap references on import; streaming JSON export and batched NDJSON import for large backups
- Import preview with `skip`, `update`, or `rename` conflict resolution before changes are applied
- Saved snapshots in Settings, optional scheduled backups via `CRON_SECRET`, and unused-image cleanup that protects trash and revision references
- Bulk pin/unpin, tag, kind conversion, and move-to-trash actions with delayed requests and undo
- Optimistic mutations with rollback and slow-mutation warnings, appearance controls with light, deep near-black dark, and high-contrast modes, account settings, password change, and account deletion
- Per-user data isolation in every API route, startup environment validation, security headers, and an unauthenticated `/api/health` endpoint

## Quick start

### 1. Install dependencies

```bash
npm install
```

### 2. Start PostgreSQL

Make sure Docker Desktop is running, then:

```bash
npm run db:up
```

This starts:

- PostgreSQL on `localhost:5433` (`notes` / `notes` / `notes`) — port 5432 was already in use on this machine
- Adminer on `http://localhost:8080`

### 3. Configure environment

Copy the example file if needed:

```bash
cp .env.example .env
```

A local `.env` is already present in this workspace and is git-ignored. Generate a real auth secret before sharing the app:

```bash
npx auth secret
```

All required values are validated at server startup by `lib/env.ts`. Optional values enable scheduled jobs.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string, e.g. `postgresql://notes:notes@localhost:5433/notes?schema=public` |
| `BETTER_AUTH_SECRET` | Yes | Session secret from `npx auth secret`; at least 32 characters |
| `BETTER_AUTH_URL` | Yes | Public app origin, e.g. `http://localhost:3000` |
| `NEXT_PUBLIC_APP_URL` | Yes | Same public origin as `BETTER_AUTH_URL` |
| `CRON_SECRET` | No | Bearer secret (16+ characters) enabling `/api/cron/backups` and `/api/cron/reminders` |
| `REMINDER_WEBHOOK_URL` | No | HTTPS webhook that receives signed due-reminder payloads |
| `REMINDER_WEBHOOK_SECRET` | No | HMAC secret (16+ characters) for webhook signatures |
| `EMAIL_API_URL` | No | Resend-style HTTP email endpoint |
| `EMAIL_API_KEY` | No | API key for the email endpoint (8+ characters) |
| `EMAIL_FROM` | No | From address/name used for reminder email |

`LOG_ALL_QUERIES=true` logs every Prisma query; otherwise only queries taking 200 ms or longer are logged. Client mutations taking 50 ms or longer warn in the browser console. Browser notifications only fire while the app tab is open; use the reminder cron for delivery when the tab is closed.

### 4. Create database tables

The migrations are included. Apply them with:

```bash
npm run db:migrate:deploy
npm run db:generate
```

When you change `prisma/schema.prisma` later, create a new migration with `npx prisma migrate dev --name <name>`.

### 5. Run the app

```bash
npm run dev
```

Open `http://localhost:3000`, register an account, and start writing.

## Editor save lifecycle

The editor keeps edits local while you type and persists them in the background. It uses a `draft → dirty → saving → saved` state machine plus `error`, `offline`, and `conflict` states.

1. Typing marks the form dirty and schedules a debounced save.
2. A first meaningful edit to a new note creates it with `POST /api/notes`; later edits use `PATCH /api/notes/:id`.
3. Requests carry `expectedUpdatedAt` so another session's changes produce a 409 instead of silent overwrites.
4. A recovered local draft waits for explicit approval before it touches the server.
5. Removing an image stages the removal until the note save succeeds, then unlinks the image.
6. Closing, navigating, losing focus, or unloading flushes or persists the draft.
7. **Add note** / **Save changes** carries the close intent through newer local edits and closes the side panel only after the server confirms the save.

This is intentionally a single-user local/optimistic editor — not collaborative multi-user editing.

## Useful commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Start the built app |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript without emitting files |
| `npm test` | Run Vitest unit tests once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run test:e2e` | Run Playwright against the configured base URL |
| `npm run test:e2e:server` | Apply migrations and start the production E2E server on port 3100 |
| `npm run db:up` | Start Postgres + Adminer containers |
| `npm run db:down` | Stop containers; data is kept in a volume |
| `npm run db:migrate` | Create and apply a migration in development |
| `npm run db:migrate:deploy` | Apply migrations without creating new ones |
| `npm run db:generate` | Regenerate the Prisma client |
| `npm run db:studio` | Open Prisma Studio |
| `npm audit` | Check dependency advisories |

## Testing

Vitest covers note-property serialization and reserved-tag rewriting, date phrases, reminder recurrence and occurrence logic, task-completion stats, validation defaults, tag normalization/merge helpers, templates and slash commands, backup parsing, image-reference helpers, import conflict resolution, NDJSON stream framing, and one-at-a-time streaming conflict resolution.

Playwright covers:

- Authentication, protected routes, health, security headers, and owner-scoped data
- The side-panel editor: explicit-save close, autosave, draft recovery, 409 conflict handling, image removal, and nested share/history overlays
- Hard-load and deep-link routes for `/notes/new`, `/notes/:id/edit`, `/notes/:id`, and preview pages
- Note kinds, task/reminder forms, reserved-tag isolation, snooze, recurrence, and task stats
- All six views, saved views, filters, sorting, grouping, keyboard chords, command palette, Board status controls, Table inline properties, and Calendar hover cards
- Title previews, note cards, dense List covers, lazy images, previews, and virtualization
- Trash restore/permanent delete, revisions, tag rename/merge, backups, imports, exports, and cron authentication
- Desktop and mobile Chromium/WebKit layouts down to 320px, 44px touch targets, safe-area dialogs, focus traps, scroll locks, scroll sliders, and axe WCAG A/AA checks

Playwright uses a separate `notes_e2e` database so it never touches your notes. Create it once:

```bash
docker exec notes-db psql -U notes -d postgres -c "CREATE DATABASE notes_e2e;"
```

Then run:

```bash
npm run build
npm test
npx playwright install chromium webkit
npm run test:e2e
```

The Playwright config applies migrations to `notes_e2e`, starts a production server on port `3100`, runs the main suite in desktop Chromium, and runs every `mobile-*.spec.ts` file in mobile Chromium (Pixel 7) and mobile WebKit (iPhone 13). CI repeats all checks against a temporary Postgres 17 service and uploads traces/screenshots when a browser test fails.

## Pages

| Route | Description |
| --- | --- |
| `/` | Public landing page with product, views, workflow, and FAQ sections |
| `/login`, `/register` | Email/password authentication |
| `/notes` | Protected workspace with six views, saved views, search, tags, bulk actions, and note panels |
| `/notes/new` | Full-page new-note editor; soft navigation opens the intercepted side-panel variant |
| `/notes/:id` | Full note detail on hard load; soft navigation opens a reading side panel |
| `/notes/:id/edit` | Full-page editor for deep links/hard loads; soft navigation switches the same panel to Editing |
| `/notes/:id/preview` | Owner-only private preview, or public preview when a valid `?token=` is present |
| `/notes?organize=tags` | Shared Organize drawer on the workspace for tag create, rename, merge, and delete |
| `/notes?organize=notebooks` | Shared Organize drawer on the workspace for notebook create, rename, and delete |
| `/notes/tags`, `/notes/notebooks` | Legacy redirects to the matching Organize drawer |
| `/notes/trash` | Protected recently-deleted notes with restore and permanent delete |
| `/settings` | Protected profile, appearance, data, backups, and image settings |

`app/notes/layout.tsx` renders the workspace alongside an `@panel` parallel slot. Soft navigation to note routes is intercepted into one focus-trapped panel shell; hard loads and reloads render the full-page equivalents.

Tag and notebook upkeep lives in one global Organize drawer (`components/organization/organization-provider.tsx`) backed by `lib/use-organization.ts`. The header menu, filter menu, command palette, and note editor all open the same drawer with `?organize=tags` or `?organize=notebooks`, so there is no competing management page or `/notes/[id]` route collision. Mutations dispatch a workspace refresh event, and the editor refreshes its tag/notebook suggestions from the same event.

## API routes

| Method | Route | Description |
| --- | --- | --- |
| `GET` / `POST` | `/api/auth/[...all]` | Better Auth endpoints |
| `GET` | `/api/health` | Unauthenticated database health check |
| `GET` / `POST` | `/api/notes` | List active notes or create one |
| `GET` / `PATCH` / `DELETE` | `/api/notes/:id` | Read, update, or soft-delete a note |
| `GET` | `/api/notes/:id/task-stats` | Completion totals and streaks for a task |
| `GET` | `/api/notes/:id/revisions` | List saved revisions for a note |
| `POST` | `/api/notes/:id/revisions/:revisionId/restore` | Restore a revision reversibly |
| `POST` / `DELETE` | `/api/notes/:id/share` | Create/renew or revoke a tokenized public link |
| `POST` | `/api/notes/bulk` | Pin, tag, change kind, or move multiple notes to trash |
| `POST` | `/api/notes/tags` | Legacy name-based tag rename/merge with revision snapshots |
| `GET` | `/api/notes/trash` | List trashed notes |
| `DELETE` | `/api/notes/trash` | Permanently delete all trashed notes |
| `POST` / `DELETE` | `/api/notes/trash/:id` | Restore or permanently delete one trashed note |
| `GET` | `/api/notes/export` | Stream notes and images as a JSON backup |
| `POST` | `/api/notes/import/preview` | Preview imports and title conflicts |
| `POST` | `/api/notes/import` | Restore small JSON imports with conflict resolution |
| `POST` | `/api/notes/import/stream` | Apply large NDJSON imports in batches with rollback |
| `GET` / `POST` | `/api/tags` | List directory tags or create one |
| `PATCH` / `DELETE` | `/api/tags/:id` | Rename/delete a directory tag and rewrite note membership |
| `POST` | `/api/tags/merge` | Merge two directory tags and rewrite membership |
| `GET` / `POST` | `/api/notebooks` | List notebooks or create one (case-insensitive unique names) |
| `PATCH` / `DELETE` | `/api/notebooks/:id` | Rename or delete a notebook |
| `GET` / `POST` | `/api/images` | List uploaded images (with orphan counts) or upload one |
| `GET` / `DELETE` | `/api/images/:id` | Serve or delete one image, including token-scoped public access |
| `GET` / `POST` | `/api/images/orphans` | Count or delete images with no active/trash/revision reference |
| `GET` / `POST` | `/api/backups` | List or create saved snapshots |
| `GET` / `DELETE` | `/api/backups/:id` | Download or delete a saved snapshot |
| `GET` / `POST` | `/api/cron/backups` | Secret-authenticated scheduled snapshot run |
| `GET` / `POST` | `/api/cron/reminders` | Secret-authenticated due-reminder delivery run |

All note/image/tag/notebook/backup routes require an authenticated session and filter by the current user's ID, except token-authorized preview requests. Cron routes require `Authorization: Bearer <CRON_SECRET>` and return 503 when cron is not configured. Share tokens are hashed with SHA-256 before storage, shown to the creator once, and can be rotated or revoked at any time. Uploads accept PNG, JPEG, WebP, GIF, and AVIF up to 5 MB each and are stored in Postgres.

### Streaming backup format

`/api/notes/export` emits the same JSON backup schema in bounded batches, so large exports never build the whole document in memory. For imports with more than 50 notes or 5 images, Settings posts NDJSON to `/api/notes/import/stream`: a `meta` header (`mode`, `conflictStrategy`, `noteCount`, `imageCount`), then `image` records, `note` records, and a final `end` record. Images are stored in batches first so note references can be remapped as notes are applied; a truncated or invalid stream rolls back any writes. Smaller imports continue to use the JSON `/api/notes/import` route.

### Scheduled reminders

When `CRON_SECRET` is set, call the reminder endpoint from a scheduler. Both `GET` and `POST` are accepted:

```bash
curl -X POST https://notes.example.com/api/cron/reminders \
  -H "Authorization: Bearer $CRON_SECRET"
```

The job scans due task/reminder occurrences in batches, delivers through configured email and signed-webhook channels, records attempts and failures in `ReminderDelivery`, and retries failed deliveries up to three times. Configure one or both channels with the optional environment variables above. Browser notifications are a separate, tab-local convenience and do not require cron.

## Project structure

```text
app/
  api/auth/[...all]/route.ts       Better Auth handler
  api/health/route.ts              Database health check
  api/notes/route.ts               List/create notes
  api/notes/[id]/route.ts          Read/update/delete a note, record task completion
  api/notes/[id]/task-stats/       Task streak/total summary
  api/notes/[id]/share/            Create/renew/revoke a public link
  api/notes/[id]/revisions/        List and restore note revisions
  api/notes/bulk/route.ts          Bulk note actions
  api/notes/tags/route.ts          Rename/merge tags with revision snapshots
  api/notes/trash/                 List/empty/restore trashed notes
  api/notes/export/route.ts        Streaming JSON backup export with images
  api/notes/import/                Preview, JSON, and batched NDJSON imports
  api/tags/                        Directory-backed tag CRUD and merge
  api/notebooks/                   Notebook CRUD
  api/backups/                     List/create/download/delete saved snapshots
  api/images/                      List/upload/serve/delete user-scoped images
  api/images/orphans/              Count/delete unused images
  api/cron/backups/route.ts        Secret-authenticated scheduled backups
  api/cron/reminders/route.ts      Secret-authenticated due-reminder delivery
  (auth)/                          Shared two-column login/register shell
  notes/(list)/page.tsx            Protected workspace with six view renderers
  notes/layout.tsx                 Renders children alongside the @panel slot
  notes/new/                       Full-page new-note editor
  notes/[id]/edit/                 Full-page note editor
  notes/@panel/                    Intercepted reading/editing panel variants
  notes/[id]/(detail)/page.tsx     Protected full note detail for deep links
  notes/[id]/preview/page.tsx      Private owner preview and tokenized public preview
  notes/tags/, notes/notebooks/    Protected managers
  notes/trash/page.tsx             Protected trash/recently-deleted notes
  settings/page.tsx                Protected settings page
  page.tsx                         Public landing page
components/
  auth/, landing/, ui/             Auth shell, marketing pieces, primitives
  notes-app.tsx                    Workspace shell, list/menu/action wiring
  note-editor-surface.tsx          Single autosaving editor used by panel and page
  note-editor-panel.tsx            Intercepted-route panel shell
  note-editor-page.tsx             Full-page editor shell
  workspace-views.tsx              List, Board, Calendar, Table, Tasks, Reminders
  view-switcher.tsx                Six-view picker, filters, saved-view manager
  task-form-popover.tsx            Task/reminder properties and snooze presets
  note-properties-panel.tsx        Note kind, ordinary tags, and property badges
  note-detail-view.tsx             Shared detail UI for page and panel
  note-detail-panel.tsx            Focus-trapped side-panel shell
  note-preview.tsx                 Title-anchored preview popover
  note-history.tsx                 Revision history and restore UI
  share-note.tsx                   Public link create/renew/revoke popover
  reminder-notifications.tsx       Tab-local browser reminder notifications
  command-palette.tsx              Ctrl/Cmd+K actions and search
  settings-app.tsx                 Profile, appearance, data, backups, images
  management/                      Shared modal shell and tag/notebook forms
lib/
  env.ts                           Validated server environment contract
  auth.ts, auth-client.ts          Better Auth server/client setup
  note-kinds.ts, note-properties.ts  Kinds, reserved tags, property serialization
  reminder-scheduling.ts           Occurrences, recurrence, and snooze math
  reminder-delivery.ts             Email/webhook delivery and webhook signatures
  task-stats-core.ts, task-stats.ts  Task completion streaks and totals
  browser-notifications.ts         Tab-local notification preferences/dedupe
  notes-query.ts                   Paged active/trash queries and cursors
  notes-files.ts                   Backup and Markdown frontmatter helpers
  revisions.ts, backups.ts         Version snapshots, streaming, and retention
  import-*.ts                      Conflict resolution and NDJSON framing
  images-*.ts, share-links.ts      Image storage, cleanup, and token authorization
  view-store.ts, view-filters.ts   View kinds, filters, and saved views
  mutations.ts, query-timing.ts    Optimistic timing and slow-query logging
prisma/schema.prisma               Database models and migrations
docker-compose.yml                 Postgres + Adminer
docs/DEPLOYMENT.md                 Production deployment guide
```

## Deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for production commands, reverse-proxy guidance, health checks, security headers, backup retention, and dependency-audit notes. For this codebase, also configure the optional reminder environment variables above if you want scheduled delivery.

## Next features to add

- PWA offline drafts and push reminders beyond the open tab
- Email verification and password resets with Mailpit
- Reminder delivery channels beyond email and signed webhooks
