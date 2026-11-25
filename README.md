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
- Note cards with sanitized Markdown excerpts, relative dates, hover/selected states, and bulk selection
- Title-anchored hover/focus preview popovers with metadata, an image cover, Markdown excerpt, and an **Open full note** link
- Tokenized public share links with optional expiry, rotation, and revocation from the note detail page
- Public `/notes/:id/preview?token=...` page with token-scoped image access; the same route stays owner-only when opened without a token
- Dedicated note detail view with rendered Markdown, pin/edit/preview/share/copy/download actions, and delete confirmation
- Pin notes, comma-separated tags, server-side search, sorting, and cursor pagination
- Markdown Write/Preview/Split modes with GFM tables, task lists, links, and code blocks
- User-scoped image uploads from the editor by button, paste, or drag/drop, with removal from notes and the settings image library
- JSON and ZIP backups that include uploaded images and remap image references on import
- Bulk pin/unpin, tag, and delete actions with one delayed request and undo
- Appearance controls, account settings, password change, and account deletion
- Autosave-style form with loading, draft, and error states
- Per-user data isolation enforced in every API route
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

Put the result in `BETTER_AUTH_SECRET` and set `BETTER_AUTH_URL` / `NEXT_PUBLIC_APP_URL` to your real domain. These values are validated at server startup; see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for production details.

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

Vitest covers validation defaults, backup parsing, and image-reference helpers. Playwright covers pin/delete/undo/bulk flows, user-scoped images, public share links, search filters, axe WCAG A/AA checks, keyboard focus behavior, security headers, and the health endpoint.

Playwright uses a separate `notes_e2e` database so it never touches your notes. Create it once:

```bash
docker exec notes-db psql -U notes -d postgres -c "CREATE DATABASE notes_e2e;"
```

Then run:

```bash
npm run build
npm test
npm run test:e2e
```

The E2E runner applies migrations to `notes_e2e` and starts a production server on port `3100`. CI repeats all checks against a temporary Postgres service.

## Pages

| Route | Description |
| --- | --- |
| `/` | Public landing page |
| `/login`, `/register` | Email/password authentication |
| `/notes` | Protected notes grid, search, tags, bulk actions, and floating editor popover |
| `/notes/:id` | Protected full note detail view with public sharing controls |
| `/notes/:id/preview` | Owner-only private preview, or public preview when a valid `?token=` is present |
| `/settings` | Protected account, appearance, data, and image settings |

## API routes

| Method | Route | Description |
| --- | --- | --- |
| `GET` / `POST` | `/api/auth/[...all]` | Better Auth endpoints |
| `GET` | `/api/health` | Unauthenticated database health check |
| `GET` | `/api/notes` | List the signed-in user's notes |
| `POST` | `/api/notes` | Create a note |
| `GET` | `/api/notes/:id` | Get one note |
| `PATCH` | `/api/notes/:id` | Update a note |
| `DELETE` | `/api/notes/:id` | Delete a note |
| `POST` / `DELETE` | `/api/notes/:id/share` | Create/renew or revoke a tokenized public link |
| `POST` | `/api/notes/bulk` | Pin, tag, or delete multiple notes |
| `GET` | `/api/notes/export` | Download all notes and images as JSON |
| `POST` | `/api/notes/import` | Restore notes/images from JSON, ZIP, or parsed Markdown |
| `GET` / `POST` | `/api/images` | List uploaded images or upload a new image |
| `GET` / `DELETE` | `/api/images/:id` | Serve or delete an uploaded image |

All note and image routes require an authenticated session and filter by the current user's ID, except token-authorized preview requests. Public share tokens are hashed with SHA-256 before storage, shown to the creator once, and can be rotated or revoked at any time. Public image access is limited to images referenced by the shared note. Uploads accept PNG, JPEG, WebP, GIF, and AVIF up to 5 MB each and are stored in Postgres.

## Project structure

```text
app/
  api/auth/[...all]/route.ts   Better Auth handler
  api/health/route.ts          Database health check
  api/notes/route.ts           List/create notes
  api/notes/[id]/route.ts      Read/update/delete a note
  api/notes/[id]/share/route.ts Create/renew/revoke a public link
  api/notes/bulk/route.ts      Bulk note actions
  api/notes/export/route.ts    JSON backup export with images
  api/notes/import/route.ts    Backup/Markdown import with image remapping
  api/images/route.ts          List/upload user-scoped images
  api/images/[id]/route.ts     Serve/delete one image, including token-scoped public access
  (auth)/layout.tsx            Shared two-column auth shell
  (auth)/login/page.tsx        Sign-in card
  (auth)/register/page.tsx     Sign-up card
  notes/page.tsx               Protected notes page
  notes/[id]/page.tsx          Protected full note detail page
  notes/[id]/preview/page.tsx  Private owner preview and tokenized public preview
  settings/page.tsx            Protected settings page
  page.tsx                     Landing page
components/
  auth/                        Flip card, sign-in/up forms, decorations
  landing/                     Sky, stickers, pen trail, notes mock
  ui/                          shadcn-style primitives
  notes-app.tsx                Notes CRUD UI with Markdown and bulk actions
  note-preview.tsx             Title-anchored popover and reusable preview panel
  note-detail.tsx              Full note detail UI
  share-note.tsx               Public link create/renew/revoke popover
  markdown-preview.tsx         Sanitized GFM preview
  settings-app.tsx             Profile, appearance, data, and account settings
lib/
  appearance.ts                Theme/accent/contrast helpers
  auth.ts                      Better Auth server config
  env.ts                       Validated server environment contract
  auth-client.ts               Better Auth React client
  notes-files.ts               Backup and Markdown frontmatter helpers
  notes-query.ts               Paged notes queries and cursors
  notes-shared.ts              Shared note types, share expiry options, and link helpers
  images-shared.ts             Image URL, token, extraction, and backup helpers
  share-links.ts               Share token generation, hashing, expiry, and authorization
  prisma.ts                    Prisma client + pg adapter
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

- Trash/recently-deleted notes and revision history
- Tag manager with rename/merge and a command palette
- Note templates and slash commands
- PWA offline drafts and push reminders
- Email verification and password resets with Mailpit
