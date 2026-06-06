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
- **Build habits** — mark complete per day, track consecutive-day streaks and weekly/monthly completion rates.
- **Break habits** — log relapses; track clean streaks (days since last relapse). Shows "No relapses" when the habit has never been relapsed.
- **Calendar** — toggle any past day (not the future) to backfill or correct history.
- **Goals** — structured `streak` or `count` targets with a deadline; progress auto-computed live. Failed-but-future goals remain visible with a "Failed ✗" badge.
- **Goals list** — filter by status, type, and habit; shows live progress, achieved date, or "No relapses" per goal.
- **Auth** — email/password, JWT stored in an httpOnly cookie with a sliding session.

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
