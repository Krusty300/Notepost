# Notes

A free, full-stack notes app built with:

- **Next.js 16** (App Router) + **React 19** + **TypeScript**
- **Tailwind CSS 4**
- **Better Auth** for email/password sign-up, sign-in, and sessions
- **Prisma 7** with **PostgreSQL 17** running in Docker Desktop
- **Zod** for server-side validation

## Features

- Email/password authentication with protected `/notes`, `/notes/:id`, `/settings`, and owner-only preview routes (public preview requires a valid share token)
- Floating desktop editor popover for creating and editing notes, with a mobile bottom-drawer fallback, draft persistence, and shortcuts
- Note cards built like the preview popover: bordered surface, image cover, badge row, title/meta, clipped Markdown excerpt, and a footer with an **Open note** link and actions; fixed cover height and compact badges keep every zone visible with uploads, and even 1rem gutters keep rows separated
- Title-anchored hover/focus preview popovers that extend the same card anatomy with richer metadata, an image cover, Markdown excerpt, and an **Open full note** link
- Tokenized public share links with optional expiry, rotation, and revocation from the note detail page
- Public `/notes/:id/preview?token=...` page with token-scoped image access; the same route stays owner-only when opened without a token
- Dedicated note detail view with rendered Markdown, pin/edit/preview/share/copy/download actions, trash confirmation, and version history
- Trash/recently-deleted notes with restore, permanent delete, and empty-trash actions; trashed notes keep their images available
- Note revision history for meaningful edits, with Markdown previews, 30-version/30-day retention, and reversible restores
- Pin notes, comma-separated tags, server-side search, sorting, and cursor pagination
- Tag manager that renames or merges tags across active and trashed notes, with a revision snapshot before each change
- `Ctrl/Cmd + K` command palette for actions, filters, tags, templates, and note search
- Built-in note templates, `/` slash commands, and a Markdown formatting toolbar in the editor
- Row-virtualized notes grid with responsive 1/2/3/4 columns and lazy-loaded note, preview, and Markdown images
- Optimistic create/update/pin/bulk/delete mutations with rollback and slow-mutation warnings
- Markdown Write/Preview/Split modes with GFM tables, task lists, links, and code blocks
- User-scoped image uploads from the editor by button, paste, or drag/drop, with removal from notes and the settings image library
- JSON and ZIP backups that include uploaded images and remap image references on import
- Streaming JSON exports and batched NDJSON imports for large backups, with per-batch writes and rollback on error
- Import preview with `skip`, `update`, or `rename` conflict resolution before changes are applied
- Saved backups in Settings, optional scheduled snapshots via `CRON_SECRET`, and unused-image cleanup that protects trash and revision references
- Bulk pin/unpin, tag, and move-to-trash actions with one delayed request and undo
- Appearance controls, account settings, password change, and account deletion
- Autosave-style form with loading, draft, and error states
- Per-user data isolation enforced in every API route
- Query timing hooks with optional full Prisma query logging and slow-query warnings
- Security headers, startup environment validation, and an unauthenticated `/api/health` endpoint for uptime checks
- StudioSurface-inspired landing page and two-column auth screens
- shadcn-style `Button`, `Card`, `Badge`, `Input`, `Label`, and `Separator` primitives
- Bricolage Grotesque font across the app, including the editor textarea and placeholder
- Adminer database UI at `http://localhost:8080`

## Setup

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

- PostgreSQL on `localhost:5433` (`notes` / `notes` / `notes`) — 5432 was already in use on this machine
- Adminer on `http://localhost:8080`

### 3. Configure environment

Copy the example file if needed:

```bash
cp .env.example .env
```

A local `.env` is already present in this workspace (git ignores `.env*`). Before deploying, generate a real secret:

```bash
npx auth secret
```

Put the result in `BETTER_AUTH_SECRET` and set `BETTER_AUTH_URL` / `NEXT_PUBLIC_APP_URL` to your real domain. These values are validated at server startup. `CRON_SECRET` is optional; set it to a long random value when you want scheduled backups. Set `LOG_ALL_QUERIES=true` to log every Prisma query; otherwise only queries taking 200 ms or longer are logged. Client mutations taking 50 ms or longer warn in the browser console. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for production details.

### 4. Create database tables

The initial migration is already included. Apply it with:

```bash
npx prisma migrate deploy
npm run db:generate
```

When you change `prisma/schema.prisma` later, create a new migration with `npx prisma migrate dev --name <name>`.

### 5. Run the app

```bash
npm run dev
```

Open `http://localhost:3000`, register an account, and start writing notes.

## Useful commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript without emitting files |
| `npm test` | Run Vitest unit tests once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run build && npm run test:e2e` | Build, then run Playwright smoke tests |
| `npm run db:up` | Start Postgres + Adminer containers |
| `npm run db:down` | Stop containers (data is kept in a volume) |
| `npx prisma migrate dev --name <name>` | Create and apply a new migration |
| `npm run db:studio` | Open Prisma Studio |
| `npm run db:generate` | Regenerate the Prisma client |
| `npm run db:migrate:deploy` | Apply migrations without creating new ones |
| `npm audit` | Check dependency advisories |

## Testing

Vitest covers validation defaults, tag normalization/merge helpers, template and slash-command helpers, backup parsing, image-reference helpers, import conflict resolution, NDJSON stream framing, and one-at-a-time streaming conflict resolution. Playwright covers pin/trash/undo/bulk flows, trash restore and permanent deletion, revision history, tag rename/merge, the command palette, templates, slash commands, inline formatting, orphan-image cleanup, import preview strategies, backups, cron authentication, user-scoped images, public share links, search filters, virtualized grid rendering, note-card spacing and preview continuity, image-card zone visibility with long content and multiple uploads, lazy cover images, streaming export/import, axe WCAG A/AA checks (including the new dialogs), keyboard focus behavior, mobile regressions (320px header overflow, one-column grid, 44px selection target, touch-visible image removal, safe-area dialogs, visual-viewport positioning, scrolling filter chips, and phone action toolbars) on Chromium and WebKit, security headers, and the health endpoint.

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

The E2E runner applies migrations to `notes_e2e` and starts a production server on port `3100`. Desktop Chromium runs the main suite; `mobile-chromium` (Pixel 7) and `mobile-webkit` (iPhone 13) run every `mobile-*.spec.ts` file. CI repeats all checks against a temporary Postgres service.

## Pages

| Route | Description |
| --- | --- |
| `/` | Public landing page |
| `/login`, `/register` | Email/password authentication |
| `/notes` | Protected notes grid, search, tags, bulk actions, and floating editor popover |
| `/notes/:id` | Protected full note detail view with public sharing controls |
| `/notes/:id/preview` | Owner-only private preview, or public preview when a valid `?token=` is present |
| `/notes/trash` | Protected recently-deleted notes with restore and permanent delete |
| `/settings` | Protected account, appearance, data, backups, and image settings |

## API routes

| Method | Route | Description |
| --- | --- | --- |
| `GET` / `POST` | `/api/auth/[...all]` | Better Auth endpoints |
| `GET` | `/api/health` | Unauthenticated database health check |
| `GET` | `/api/notes` | List the signed-in user's active notes |
| `POST` | `/api/notes` | Create a note |
| `GET` | `/api/notes/:id` | Get one active note |
| `PATCH` | `/api/notes/:id` | Update a note and snapshot a meaningful revision |
| `DELETE` | `/api/notes/:id` | Move a note to trash |
| `GET` | `/api/notes/:id/revisions` | List saved revisions for a note |
| `POST` | `/api/notes/:id/revisions/:revisionId/restore` | Restore a revision reversibly |
| `POST` / `DELETE` | `/api/notes/:id/share` | Create/renew or revoke a tokenized public link |
| `POST` | `/api/notes/bulk` | Pin, tag, or move multiple notes to trash |
| `POST` | `/api/notes/tags` | Rename or merge tags with revision snapshots |
| `GET` | `/api/notes/trash` | List trashed notes |
| `DELETE` | `/api/notes/trash` | Permanently delete all trashed notes |
| `POST` / `DELETE` | `/api/notes/trash/:id` | Restore or permanently delete one trashed note |
| `GET` | `/api/notes/export` | Stream all notes and images as a JSON backup |
| `POST` | `/api/notes/import/preview` | Preview imports and title conflicts |
| `POST` | `/api/notes/import` | Restore small JSON imports with conflict resolution |
| `POST` | `/api/notes/import/stream` | Apply large NDJSON imports in batches with rollback |
| `GET` / `POST` | `/api/images` | List uploaded images (with orphan counts) or upload one |
| `GET` / `DELETE` | `/api/images/:id` | Serve or delete an uploaded image |
| `GET` / `POST` | `/api/images/orphans` | Count or delete images with no active/trash/revision reference |
| `GET` / `POST` | `/api/backups` | List or create saved snapshots |
| `GET` / `DELETE` | `/api/backups/:id` | Download or delete a saved snapshot |
| `GET` / `POST` | `/api/cron/backups` | Secret-authenticated scheduled snapshot run |

### Streaming backup format

`/api/notes/export` emits the same JSON backup schema in bounded batches, so large exports never build the whole document in memory. For imports with more than 50 notes or 5 images, Settings posts NDJSON to `/api/notes/import/stream`: a `meta` header (`mode`, `conflictStrategy`, `noteCount`, `imageCount`), then `image` records, `note` records, and a final `end` record. Images are stored in batches first so note references can be remapped as notes are applied; a truncated or invalid stream rolls back any writes. Smaller imports continue to use the JSON `/api/notes/import` route.

All note and image routes require an authenticated session and filter by the current user's ID, except token-authorized preview requests. `/api/cron/backups` is the only other non-session route: it requires `Authorization: Bearer <CRON_SECRET>` and returns 503 when cron is not configured. Public share tokens are hashed with SHA-256 before storage, shown to the creator once, and can be rotated or revoked at any time. Public image access is limited to images referenced by an active shared note. Uploads accept PNG, JPEG, WebP, GIF, and AVIF up to 5 MB each and are stored in Postgres.

## Project structure

```text
app/
  api/auth/[...all]/route.ts   Better Auth handler
  api/health/route.ts          Database health check
  api/notes/route.ts           List/create notes
  api/notes/[id]/route.ts      Read/update/delete a note
  api/notes/[id]/share/route.ts Create/renew/revoke a public link
  api/notes/[id]/revisions/    List and restore note revisions
  api/notes/bulk/route.ts      Bulk note actions
  api/notes/tags/route.ts      Rename/merge tags with revision snapshots
  api/notes/trash/             List/empty trashed notes
  api/notes/export/route.ts    Streaming JSON backup export with images
  api/notes/import/route.ts    Small backup/Markdown import with conflict resolution
  api/notes/import/preview/    Preview imports before applying them
  api/notes/import/stream/     Batched NDJSON import with rollback
  api/backups/                 List/create/download/delete saved snapshots
  api/cron/backups/route.ts    Secret-authenticated scheduled backups
  api/images/route.ts          List/upload user-scoped images
  api/images/[id]/route.ts     Serve/delete one image, including token-scoped public access
  api/images/orphans/route.ts  Count/delete unused images
  (auth)/layout.tsx            Shared two-column auth shell
  (auth)/login/page.tsx        Sign-in card
  (auth)/register/page.tsx     Sign-up card
  notes/page.tsx               Protected notes page
  notes/[id]/page.tsx          Protected full note detail page
  notes/[id]/preview/page.tsx  Private owner preview and tokenized public preview
  notes/trash/page.tsx         Protected trash/recently-deleted notes
  settings/page.tsx            Protected settings page
  page.tsx                     Landing page
components/
  auth/                        Flip card, sign-in/up forms, decorations
  landing/                     Sky, stickers, pen trail, notes mock
  ui/                          shadcn-style primitives
  notes-app.tsx                Notes CRUD UI with Markdown, bulk actions, and editor tools
  command-palette.tsx          Ctrl/Cmd+K command palette
  tag-manager.tsx              Tag rename/merge dialog
  note-preview.tsx             Title-anchored popover and reusable preview panel
  note-detail.tsx              Full note detail UI
  note-history.tsx             Revision history dialog and restore UI
  trash-app.tsx                Trash list with restore/permanent delete
  share-note.tsx               Public link create/renew/revoke popover
  markdown-preview.tsx         Sanitized GFM preview
  settings-app.tsx             Profile, appearance, data, and account settings
lib/
  appearance.ts                Theme/accent/contrast helpers
  auth.ts                      Better Auth server config
  env.ts                       Validated server environment contract
  auth-client.ts               Better Auth React client
  notes-files.ts               Backup and Markdown frontmatter helpers
  notes-query.ts               Paged active/trash queries and cursors
  notes-shared.ts              Shared note, revision, and backup types
  tag-manager.ts               Tag normalization, matching, and rewrite helpers
  templates.ts                 Built-in templates, slash commands, and editor helpers
  revisions.ts                 Revision snapshots, pruning, and change detection
  backups.ts                   Backup building, streaming, storage, and retention
  import-conflicts.ts          Title-based import conflict resolution
  import-stream.ts             NDJSON record encoding and parsing
  import-request.ts            Shared import validation and image byte checks
  images-shared.ts             Image URL, token, extraction, and backup helpers
  image-store.ts               Image metadata, orphan detection, and cleanup
  share-links.ts               Share token generation, hashing, expiry, and authorization
  mutations.ts                 Optimistic mutation timing and slow-mutation warnings
  query-timing.ts              Slow-query logging and optional full Prisma query logs
  prisma.ts                    Prisma client + pg adapter with query timing
  session.ts                   Server-side session helper
  utils.ts                     cn() class helper
  validations.ts               Zod schemas
prisma/schema.prisma           Database models
docker-compose.yml             Postgres + Adminer
docs/DEPLOYMENT.md             Production deployment guide
```

## Deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for environment variables, production commands, reverse-proxy guidance, health checks, security headers, backups, and dependency-audit notes.

## Next features to add

- PWA offline drafts and push reminders
- Email verification and password resets with Mailpit
