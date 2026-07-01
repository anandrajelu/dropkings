# DropKings

A single-organizer tool for running a **badminton doubles** league (group round-robin →
top-4 knockout playoff), fronted by a fully public, search-indexable read-only site.

Built per `DropKings-TASKS.md` (v2.0 feature set: group stage + knockout, 3–6 teams).

## Stack

- **Next.js** (App Router) + TypeScript
- **Drizzle ORM** over the **Neon** serverless Postgres driver (pooled at runtime)
- **Server Actions** for every mutation, guarded by env-var organizer auth
- **ISR + on-demand `revalidatePath()`** for fresh-on-load public pages
- **argon2id** password hashing + iron-session-style sealed HTTP-only cookie
- **Vitest** for the pure-domain unit suites
- **Tailwind CSS v4** with the cobalt design tokens

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in the values (defaults match docker-compose)
npm run hash:password -- "your-password"   # paste output into ORGANIZER_PASSWORD_HASH

docker compose up -d         # local Postgres on :55432 (matches .env.local)
npm run db:migrate           # apply migrations (uses DATABASE_URL_UNPOOLED)
npm run dev                  # http://localhost:3000
```

> `.env.example`'s default `DATABASE_URL` already points at the compose DB
> (`postgresql://postgres:postgres@127.0.0.1:55432/dropkings`), so for local dev
> you only need to fill in `ORGANIZER_EMAIL`, `ORGANIZER_PASSWORD_HASH`, and
> `SESSION_SECRET`.

## Running with seed data

`npm run db:seed` wipes the DB and inserts a representative set of leagues so
every screen has content:

- a **live** group-stage league (`T. Nagar Monsoon Doubles`) — the one editable
  league; visit `/admin` to enter results / start the playoff
- a **complete** league (`Besant Nagar Spring Doubles`) with a full bracket + champion
- an **abandoned** league (`Velachery Doubles Cup`)

```bash
docker compose up -d   # ensure Postgres is running
npm run db:migrate     # first time only (or after schema changes)
npm run db:seed        # reset + load sample leagues
npm run dev            # public site at /, organizer at /admin/login
```

`db:seed` reads `DATABASE_URL` from `.env.local`. It TRUNCATEs all tables, so
only run it against a development database.

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run test` | Vitest (pure-domain unit tests) |
| `npm run db:generate` | Generate Drizzle migration |
| `npm run db:migrate` | Apply migrations (unpooled URL) |
| `npm run db:seed` | Reset the DB and load sample leagues (dev only) |
| `npm run hash:password -- "<pw>"` | Print an argon2id hash for the organizer |

## Project structure

```
app/
  (public)/         # anonymous, ISR-cached: league index + detail, sitemap, robots
  admin/            # auth-gated organizer console (force-dynamic)
lib/
  db/               # Drizzle schema + Neon client / read helpers
  auth/             # session sealing + requireOrganizer()
  domain/           # pure logic: validation, fixtures, standings, bracket (unit-tested)
  actions/          # Server Actions (lifecycle, teams, fixtures, results, playoff)
drizzle/            # generated migrations
scripts/            # one-off tooling (password hashing)
```

## Environment

See `.env.example`. Secrets live only in env vars — there is no `users` table and no
public mutation surface. Credential rotation = redeploy with a new `ORGANIZER_PASSWORD_HASH`.

## Deployment (Vercel + Neon)

Migrations run **at deploy time** against the direct (unpooled) URL — never per request.

### 1. Neon

1. Create a Neon project and a database (e.g. `dropkings`).
2. Copy both connection strings:
   - **Pooled** (host contains `-pooler`) → `DATABASE_URL` (runtime).
   - **Direct / unpooled** → `DATABASE_URL_UNPOOLED` (migrations only).
3. `gen_random_uuid()` is built in on Postgres 13+; if your instance needs it,
   enable the extension once: `CREATE EXTENSION IF NOT EXISTS pgcrypto;`.

### 2. Vercel

1. Import the repo. The framework preset is **Next.js**.
2. `vercel.json` sets the build command to `npm run db:migrate && npm run build`,
   so the schema is applied before the app is built. (`drizzle-kit migrate`
   reads `DATABASE_URL_UNPOOLED` from the injected env.)
3. Set the project environment variables (Production + Preview):

   | Variable | Notes |
   |---|---|
   | `DATABASE_URL` | Neon **pooled** string (runtime) |
   | `DATABASE_URL_UNPOOLED` | Neon **direct** string (migrations) |
   | `ORGANIZER_EMAIL` | the sole organizer login |
   | `ORGANIZER_PASSWORD_HASH` | `npm run hash:password -- "<pw>"` output |
   | `SESSION_SECRET` | ≥ 32 random bytes |
   | `NEXT_PUBLIC_SITE_URL` | public origin for sitemap/robots (optional) |

4. Deploy. The public site is live and indexable; the organizer logs in at
   `/admin/login` and can run a league end-to-end.

### Credential rotation

There is no password reset flow by design. To rotate: generate a new hash with
`npm run hash:password`, update `ORGANIZER_PASSWORD_HASH` in Vercel, and redeploy.
