# Habit Shaper — Design Spec
Date: 2026-06-04

## Overview

A lightweight web application for building positive habits and breaking negative ones through daily tracking, streak management, and goal-setting. Users can log completions (or relapses) for any day — past or present — via a calendar view.

---

## Stack

| Layer | Choice | Reason |
|---|---|---|
| Frontend | React + TypeScript + Vite | Fast dev server, TS-first |
| Routing | TanStack Router | Type-safe routes/params, same ecosystem as Query |
| Server state | TanStack Query (via tRPC client) | Cache, loading states, invalidation |
| Backend | Hono + TypeScript | Lightweight, fast Docker startup, TS-native |
| API layer | tRPC | End-to-end type safety, shared types across frontend/backend |
| ORM | Drizzle ORM | Lightweight (no binary), schema-as-TS-code, built-in migrations |
| Database | MySQL 8 | As specified |
| Auth | JWT in HTTP-only cookie | Prevents XSS token theft |
| Styling | Tailwind CSS + shadcn/ui | Utility-first + accessible component primitives (Radix UI based, code lives in repo) |
| Containerization | Docker Compose | Single `docker compose up` to run everything |

---

## Architecture

### Monorepo Layout

```
habit-shaper/
├── backend/
│   ├── src/
│   │   ├── db/           # Drizzle schema + migrations
│   │   ├── routers/      # tRPC routers: auth, habits, habitLogs, goals
│   │   ├── middleware/   # JWT auth context
│   │   └── index.ts      # Hono app entry
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── routes/       # TanStack Router file-based routes
│   │   ├── components/
│   │   ├── lib/          # tRPC client, auth helpers
│   │   └── main.tsx
│   ├── Dockerfile
│   └── package.json
├── compose.yml
├── .env.example
└── README.md
```

### Docker Compose Services

| Service | Image | Notes |
|---|---|---|
| `db` | MySQL 8 | Persisted via named volume |
| `backend` | Node (custom Dockerfile) | `depends_on: db` with healthcheck |
| `frontend` | Node/nginx (custom Dockerfile) | Vite dev server |

**Backend startup sequence:**
1. Wait for DB healthcheck to pass
2. Run Drizzle migrations (`drizzle-kit migrate`)
3. Run seed script if `SEED_ON_BOOT=true`
4. Start Hono server

---

## Data Model

### `users`
| Column | Type | Notes |
|---|---|---|
| id | int PK auto-increment | |
| email | varchar(255) unique | |
| password_hash | varchar(255) | bcrypt |
| created_at | timestamp | |
| updated_at | timestamp | |

### `habits`
| Column | Type | Notes |
|---|---|---|
| id | int PK auto-increment | |
| user_id | int FK → users.id | ON DELETE CASCADE |
| name | varchar(255) | |
| type | enum('build','break') | |
| created_at | timestamp | |
| updated_at | timestamp | |
| archived_at | timestamp nullable | Soft delete — never hard deleted |

### `habit_logs`
| Column | Type | Notes |
|---|---|---|
| id | int PK auto-increment | |
| habit_id | int FK → habits.id | ON DELETE CASCADE |
| logged_date | DATE | |
| created_at | timestamp | |

Unique constraint on `(habit_id, logged_date)`.  
Semantics by habit type:
- `build` — log present = completed that day
- `break` — log present = relapsed that day

Logs are toggled (insert/delete), never updated — no `updated_at`.

### `goals`
| Column | Type | Notes |
|---|---|---|
| id | int PK auto-increment | |
| habit_id | int FK → habits.id | ON DELETE CASCADE |
| title | varchar(255) | |
| target_type | enum('streak','count') | |
| target_value | int | Streak length OR count threshold |
| target_date | DATE | Deadline / end of counting window |
| period_start | DATE nullable | Required for `count` goals — start of counting window |
| achieved_at | timestamp nullable | Set when goal is met |
| created_at | timestamp | |
| updated_at | timestamp | |

**Count goal semantics (inferred from habit type):**
- `build` + `count` → complete **≥** target_value times between period_start and target_date
- `break` + `count` → relapse **≤** target_value times between period_start and target_date
- `streak` → achieve N consecutive days by target_date (both habit types)

### FK Constraints Summary
```
habits.user_id        → users.id       ON DELETE CASCADE
habit_logs.habit_id   → habits.id      ON DELETE CASCADE
goals.habit_id        → habits.id      ON DELETE CASCADE
```

**Application rule:** habits are only soft deleted (archived_at). Hard delete is never exposed via any tRPC procedure.

---

## Computed Fields (not stored)

All computed at query time from `habit_logs`:

| Field | Logic |
|---|---|
| Build streak | Consecutive days ending today where a log exists |
| Break clean streak | Consecutive days ending today where no log exists, back to last relapse (or habit creation) |
| Weekly completion rate | Count of logs in current ISO week; missed = 7 − count |
| Monthly completion rate | Count of logs in current calendar month; missed = days_in_month − count |
| Goal progress | For streak goals: current streak / target_value. For count goals: count of logs in [period_start, target_date] / target_value |

---

## Auth

- **Storage:** JWT in `httpOnly; SameSite=Strict` cookie — never accessible to JS
- **Verification:** tRPC context middleware reads cookie on every request, attaches `userId` to context. Protected procedures throw `UNAUTHORIZED` if missing/invalid.
- **Session:** Sliding expiry — the auth middleware reissues the cookie on every successful authenticated request (not just `auth.me()`). This means any API interaction resets the expiry clock, handling the case where a user keeps the tab open for days without a page reload. `auth.me()` is still called on app mount to validate the session and populate the current user.
- **Expired session handling:** A tRPC error link on the client intercepts `UNAUTHORIZED` responses and redirects to `/login`, ensuring graceful failure if the session does fully expire.
- **CORS:** Backend allows credentials from `CORS_ORIGIN`.

---

## tRPC API

### `auth` router
```
auth.register(email, password)   → sets cookie, returns { user }
auth.login(email, password)      → sets cookie, returns { user }
auth.me()                        → slides cookie expiry, returns { user }
auth.logout()                    → clears cookie, returns void
```

### `habits` router (protected)
```
habits.list()                    → Habit[]
habits.getById(id)               → Habit + computed stats + goals
habits.create(name, type)        → Habit
habits.update(id, name)          → Habit   (type is immutable — changing it would invalidate log semantics)
habits.archive(id)               → Habit   (soft delete)
```

### `habitLogs` router (protected)
```
habitLogs.toggle(habitId, date)  → { logged: boolean }
```

### `goals` router (protected)
```
goals.list()                     → Goal[]  (all goals for current user, cross-habit)
goals.listByHabit(habitId)       → Goal[]
goals.create(habitId, ...)       → Goal
goals.update(id, ...)            → Goal
goals.delete(id)                 → void
```

`habits.getById` returns the habit with precomputed streak, weekly/monthly rates, and goals with progress — single round-trip for the detail page.

Delete operations return `void` — promise fulfillment is the success contract.

---

## Frontend Routes

```
/login
/register
/                          Dashboard — today's habits, mark complete/relapse, streak summary
/habits                    All habits list with streak + rates
/habits/new
/habits/$habitId           Detail: calendar toggle, streak, rates, linked goals
/habits/$habitId/edit
/goals                     All goals list (cross-habit)
/goals/new
/goals/$goalId/edit
```

### Key Pages

**Dashboard (`/`):** Lists every habit grouped by type (build / break). Each row shows name, current streak, and a today-toggle button. Primary daily driver — no sub-navigation needed for the common case.

**Habit detail (`/habits/$habitId`):** Monthly calendar grid (navigable back in time). Each day is clickable to toggle its log. Below the calendar: streak, weekly/monthly completion rates, and linked goals with progress bars.

**Goal form:** Picks habit, target type, target value, target date. `period_start` field shown only when `count` type is selected.

**Navigation:** Top nav bar — Dashboard, Habits, Goals, Logout.

---

## Seed Data

Controlled by `SEED_ON_BOOT=true` env var. Idempotent — skips if demo user already exists.

**Demo user:** `demo@example.com` / `password123`

**Seeded data:**
- 3 build habits (Meditate, Exercise, Read) — ~30 days of logs with a few missed days
- 2 break habits (Doomscrolling, Junk Food) — history with 1–2 relapses
- 1–2 goals per habit, covering both `streak` and `count` target types

Logs are backdated to exercise the calendar view, streak calculation, and weekly/monthly completion rates.

---

## Environment Variables

```dotenv
# .env.example
DB_HOST=db
DB_PORT=3306
DB_NAME=habitshaper
DB_USER=habitshaper
DB_PASSWORD=changeme

JWT_SECRET=changeme

CORS_ORIGIN=http://localhost:5173

SEED_ON_BOOT=true
```
