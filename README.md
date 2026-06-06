# Habit Shaper

A lightweight web app for building good habits and breaking bad ones — daily tracking, streaks, completion rates, and structured goals.

## Stack
React + Vite + TanStack Router/Query · tRPC · Hono · Drizzle ORM · MySQL 8 · Tailwind + shadcn/ui · Docker Compose.

## Run it (Docker only)

Prerequisites: Docker + Docker Compose. No Node or MySQL needed locally.

```bash
cp .env.example .env      # adjust secrets if you like
docker compose up --build
```

- Frontend: http://localhost:5173
- Backend (tRPC): http://localhost:3000/trpc
- Health check: http://localhost:3000/health

Migrations and demo seed data run automatically on first boot.

### Demo login

> **Demo credentials (seeded by `npm run db:seed`):** `demo@example.com` / `password123`

## Environment variables

| Variable | Description | Example |
|---|---|---|
| `DB_HOST` | MySQL host | `db` |
| `DB_PORT` | MySQL port | `3306` |
| `DB_NAME` | Database name | `habitshaper` |
| `DB_USER` | DB user | `habitshaper` |
| `DB_PASSWORD` | DB password | `changeme` |
| `MYSQL_ROOT_PASSWORD` | MySQL root password | `changeme-root` |
| `JWT_SECRET` | Secret for signing session JWTs | long random string |
| `SESSION_TTL_DAYS` | Session lifetime (sliding) | `7` |
| `CORS_ORIGIN` | Allowed frontend origin | `http://localhost:5173` |
| `BACKEND_PORT` | Backend listen port | `3000` |
| `SEED_ON_BOOT` | Seed demo data on first boot | `true` |

## Features

**Habits**
- **Build habits** — mark complete per day; consecutive-day streak resets on any missed day.
- **Break habits** — log relapses; clean streak counts days since the last relapse. Shows "No relapses" when the habit has never been relapsed.
- **Calendar** — toggle any past day to backfill or correct history; future days are locked.
- **Untrack / retrack** — remove a habit from the dashboard without archiving it; retrack later to bring it back.
- **Archive** — soft-deletes a habit (with confirmation); history is preserved.

**Stats & progress**
- **Streak** — consecutive build days, or days clean since last relapse for break habits.
- **Weekly / monthly rates** — completion count vs elapsed days only (future days not counted as missed).
- **Habit detail** — calendar, streak, weekly/monthly stats, and linked active goals in one page.

**Goals**
- **Streak goals** — reach N consecutive days by a deadline; detects mathematical impossibility early and marks them "Failed ✗".
- **Count goals** — complete ≥ N times (build) or relapse ≤ N times (break) within a date window.
- **Live progress** — computed on every load; achieved date stamped automatically and cleared if a retroactive log correction un-achieves the goal.
- **Status** — `on_track`, `achieved` (green "Done ✓"), or `failed` (red "Failed ✗"). Goals that have failed but whose deadline hasn't passed yet remain visible.
- **Goals list** — search by title or habit name; filter by status (Active / Upcoming / Past), type (Streak / Count), and habit; bi-directional sort; paginated.

**Dashboard**
- Lists all tracked habits with today's toggle button, streak, and weekly/monthly stats per card.
- Empty state CTA when no habits are tracked.

**Habits list**
- Search, build/break filter, bi-directional sort (date or name), server-side pagination.

**UX details**
- Timezone-aware — the client passes its local date for all streak and rate calculations; no UTC drift.
- Searchable combobox for habit selection in goal forms.
- Confirmation dialogs before archive and goal deletion.

**Auth**
- Email/password; JWT in an `httpOnly; SameSite=Strict` cookie with sliding session expiry.

## Local development (recommended)

MySQL in Docker, backend + frontend running natively with HMR.

Prerequisites: Docker + Node 22 + pnpm.

```bash
cp .env.example .env                          # defaults work as-is for local dev
docker compose -f compose.dev.yml up -d       # start MySQL on localhost:3306
pnpm install
pnpm --filter backend db:migrate              # run once (and after schema changes)
pnpm dev                                      # backend :3000 + frontend :5173 with HMR
```

`pnpm dev` runs backend (`tsx watch`) and frontend (`vite`) concurrently with colour-coded output. Stop with `Ctrl-C`.

To seed demo data: `pnpm --filter backend db:seed`

To wipe all data and start fresh (drops tables, re-runs migrations, re-seeds): `pnpm db:reset`

## Full Docker (no local Node needed)

```bash
cp .env.example .env
docker compose up --build
```

## Tests

```bash
pnpm --filter backend test          # unit tests (stats, auth, env)
# integration tests need a reachable MySQL:
TEST_DB_URL=1 DB_HOST=127.0.0.1 ... pnpm --filter backend test
```

## Project layout
- `backend/` — Hono + tRPC API, Drizzle schema/migrations, stats logic, seed.
- `frontend/` — React app, TanStack Router routes, shadcn/ui components.
- `docs/superpowers/` — design spec and this implementation plan.
