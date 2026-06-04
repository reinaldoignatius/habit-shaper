# Habit Shaper Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a containerized full-stack habit-tracking web app where users register, create build/break habits, toggle daily logs on a calendar, track streaks and completion rates, and set structured goals — all runnable with a single `docker compose up`.

**Architecture:** A pnpm monorepo with a Hono + tRPC backend (Drizzle ORM over MySQL 8, JWT-in-httpOnly-cookie auth) and a React + Vite + TanStack Router/Query frontend consuming the tRPC API with end-to-end type safety. Streaks and completion rates are computed at query time from a `habit_logs` table. Migrations and idempotent seed data run automatically on backend boot.

**Tech Stack:** TypeScript, Hono, tRPC v11, Drizzle ORM, MySQL 8, Zod, bcrypt, jsonwebtoken, React 18, Vite, TanStack Router, TanStack Query, Tailwind CSS, shadcn/ui, Vitest, Docker Compose.

**Reference:** Design spec at `docs/superpowers/specs/2026-06-04-habit-shaper-design.md`.

---

## File Structure

```
habit-shaper/
├── package.json                     # pnpm workspace root
├── pnpm-workspace.yaml
├── compose.yml
├── .env.example
├── .gitignore
├── .dockerignore
├── README.md
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   ├── drizzle.config.ts
│   ├── vitest.config.ts
│   ├── Dockerfile
│   ├── docker-entrypoint.sh         # migrate → seed → start
│   ├── drizzle/                     # generated SQL migrations
│   └── src/
│       ├── index.ts                 # Hono app entry + tRPC mount
│       ├── env.ts                   # validated env vars
│       ├── db/
│       │   ├── client.ts            # Drizzle client
│       │   ├── schema.ts            # tables: users, habits, habit_logs, goals
│       │   ├── migrate.ts           # programmatic migration runner
│       │   └── seed.ts              # idempotent demo data
│       ├── trpc/
│       │   ├── trpc.ts              # init, context, publicProcedure, protectedProcedure
│       │   └── router.ts            # appRouter (root)
│       ├── routers/
│       │   ├── auth.ts
│       │   ├── habits.ts
│       │   ├── habitLogs.ts
│       │   └── goals.ts
│       ├── lib/
│       │   ├── auth.ts              # hash/verify password, sign/verify JWT, cookie helpers
│       │   └── stats.ts            # streak + completion-rate + goal-progress computation
│       └── __tests__/
│           ├── stats.test.ts
│           ├── auth.test.ts
│           └── routers.test.ts
└── frontend/
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    ├── tailwind.config.ts
    ├── postcss.config.js
    ├── components.json              # shadcn/ui config
    ├── index.html
    ├── Dockerfile
    ├── nginx.conf
    └── src/
        ├── main.tsx
        ├── index.css
        ├── lib/
        │   ├── trpc.ts              # tRPC react client + types from backend
        │   └── utils.ts            # cn() helper for shadcn
        ├── components/
        │   ├── ui/                  # shadcn components (generated)
        │   ├── Nav.tsx
        │   ├── HabitCard.tsx
        │   ├── HabitCalendar.tsx
        │   ├── GoalProgress.tsx
        │   └── ProtectedRoute.tsx
        ├── routes/                  # TanStack Router (file-based)
        │   ├── __root.tsx
        │   ├── index.tsx            # dashboard
        │   ├── login.tsx
        │   ├── register.tsx
        │   ├── habits.index.tsx
        │   ├── habits.new.tsx
        │   ├── habits.$habitId.tsx
        │   ├── habits.$habitId.edit.tsx
        │   ├── goals.index.tsx
        │   ├── goals.new.tsx
        │   └── goals.$goalId.edit.tsx
        └── routeTree.gen.ts         # auto-generated
```

**Type flow:** `backend/src/trpc/router.ts` exports `type AppRouter`. The frontend imports it type-only in `frontend/src/lib/trpc.ts`, giving end-to-end type safety without runtime coupling. The backend must be built (or its types available) for the frontend to typecheck — in dev, the monorepo shares the source via a path import.

---

## Phase 0 — Monorepo & Tooling Scaffold

### Task 0.1: Initialize pnpm workspace root

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `.gitignore`, `.dockerignore`, `.env.example`

- [ ] **Step 1: Create `pnpm-workspace.yaml`**

```yaml
packages:
  - backend
  - frontend
```

- [ ] **Step 2: Create root `package.json`**

```json
{
  "name": "habit-shaper",
  "private": true,
  "type": "module",
  "scripts": {
    "dev:backend": "pnpm --filter backend dev",
    "dev:frontend": "pnpm --filter frontend dev",
    "build": "pnpm --filter backend build && pnpm --filter frontend build",
    "test": "pnpm --filter backend test"
  },
  "packageManager": "pnpm@10.11.0"
}
```

- [ ] **Step 3: Create `.gitignore`**

```gitignore
node_modules/
dist/
build/
.env
*.local
.DS_Store
*.pem
*.key
*.crt
coverage/
frontend/src/routeTree.gen.ts
```

- [ ] **Step 4: Create `.dockerignore`**

```dockerignore
**/node_modules
**/dist
**/build
.git
.env
*.md
```

- [ ] **Step 5: Create `.env.example`**

```dotenv
# Database
DB_HOST=db
DB_PORT=3306
DB_NAME=habitshaper
DB_USER=habitshaper
DB_PASSWORD=changeme
MYSQL_ROOT_PASSWORD=changeme-root

# Auth
JWT_SECRET=replace-with-a-long-random-string
SESSION_TTL_DAYS=7

# CORS / app
CORS_ORIGIN=http://localhost:5173
BACKEND_PORT=3000

# Seed
SEED_ON_BOOT=true
```

- [ ] **Step 6: Commit**

```bash
git add package.json pnpm-workspace.yaml .gitignore .dockerignore .env.example
git commit -m "chore: scaffold pnpm monorepo root and env template"
```

---

## Phase 1 — Backend Foundation

### Task 1.1: Backend package + TypeScript config

**Files:**
- Create: `backend/package.json`, `backend/tsconfig.json`, `backend/vitest.config.ts`

- [ ] **Step 1: Create `backend/package.json`**

```json
{
  "name": "backend",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "test": "vitest run",
    "test:watch": "vitest",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "tsx src/db/migrate.ts",
    "db:seed": "tsx src/db/seed.ts"
  },
  "dependencies": {
    "@hono/node-server": "^1.13.7",
    "@hono/trpc-server": "^0.3.4",
    "@trpc/server": "^11.0.0",
    "bcryptjs": "^2.4.3",
    "drizzle-orm": "^0.36.4",
    "hono": "^4.6.14",
    "jsonwebtoken": "^9.0.2",
    "mysql2": "^3.11.5",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@types/bcryptjs": "^2.4.6",
    "@types/jsonwebtoken": "^9.0.7",
    "@types/node": "^22.10.1",
    "drizzle-kit": "^0.28.1",
    "tsx": "^4.19.2",
    "typescript": "^5.7.2",
    "vitest": "^2.1.8"
  }
}
```

- [ ] **Step 2: Create `backend/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "moduleResolution": "bundler",
    "lib": ["ES2022"],
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist"]
}
```

- [ ] **Step 3: Create `backend/vitest.config.ts`**

```typescript
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
```

- [ ] **Step 4: Install dependencies**

Run: `pnpm install`
Expected: lockfile created, no errors.

- [ ] **Step 5: Commit**

```bash
git add backend/package.json backend/tsconfig.json backend/vitest.config.ts pnpm-lock.yaml
git commit -m "chore(backend): add package, tsconfig, vitest config"
```

---

### Task 1.2: Environment validation module

**Files:**
- Create: `backend/src/env.ts`
- Test: `backend/src/__tests__/env.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// backend/src/__tests__/env.test.ts
import { describe, it, expect } from "vitest";
import { parseEnv } from "../env.js";

describe("parseEnv", () => {
  const base = {
    DB_HOST: "db",
    DB_PORT: "3306",
    DB_NAME: "habitshaper",
    DB_USER: "habitshaper",
    DB_PASSWORD: "pw",
    JWT_SECRET: "secret",
    SESSION_TTL_DAYS: "7",
    CORS_ORIGIN: "http://localhost:5173",
    BACKEND_PORT: "3000",
    SEED_ON_BOOT: "true",
  };

  it("parses a valid environment with correct types", () => {
    const env = parseEnv(base);
    expect(env.DB_PORT).toBe(3306);
    expect(env.SESSION_TTL_DAYS).toBe(7);
    expect(env.SEED_ON_BOOT).toBe(true);
    expect(env.CORS_ORIGIN).toBe("http://localhost:5173");
  });

  it("throws when a required variable is missing", () => {
    const { JWT_SECRET, ...missing } = base;
    expect(() => parseEnv(missing)).toThrow();
  });

  it("treats SEED_ON_BOOT=false as false", () => {
    expect(parseEnv({ ...base, SEED_ON_BOOT: "false" }).SEED_ON_BOOT).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter backend test src/__tests__/env.test.ts`
Expected: FAIL — cannot find module `../env.js`.

- [ ] **Step 3: Implement `backend/src/env.ts`**

```typescript
import { z } from "zod";

const schema = z.object({
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive(),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  JWT_SECRET: z.string().min(1),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(7),
  CORS_ORIGIN: z.string().url(),
  BACKEND_PORT: z.coerce.number().int().positive().default(3000),
  SEED_ON_BOOT: z
    .string()
    .transform((v) => v.toLowerCase() === "true")
    .default("false"),
});

export type Env = z.infer<typeof schema>;

export function parseEnv(source: NodeJS.ProcessEnv | Record<string, string | undefined>): Env {
  return schema.parse(source);
}

export const env = parseEnv(process.env);
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter backend test src/__tests__/env.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/env.ts backend/src/__tests__/env.test.ts
git commit -m "feat(backend): add validated env module"
```

---

### Task 1.3: Drizzle schema

**Files:**
- Create: `backend/src/db/schema.ts`, `backend/drizzle.config.ts`

- [ ] **Step 1: Create `backend/src/db/schema.ts`**

```typescript
import {
  mysqlTable,
  int,
  varchar,
  mysqlEnum,
  date,
  timestamp,
  unique,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  passwordHash: varchar("password_hash", { length: 255 }).notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
});

export const habits = mysqlTable("habits", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  type: mysqlEnum("type", ["build", "break"]).notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  archivedAt: timestamp("archived_at"),
});

export const habitLogs = mysqlTable(
  "habit_logs",
  {
    id: int("id").autoincrement().primaryKey(),
    habitId: int("habit_id")
      .notNull()
      .references(() => habits.id, { onDelete: "cascade" }),
    loggedDate: date("logged_date").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    uniqHabitDate: unique("uniq_habit_date").on(t.habitId, t.loggedDate),
  }),
);

export const goals = mysqlTable("goals", {
  id: int("id").autoincrement().primaryKey(),
  habitId: int("habit_id")
    .notNull()
    .references(() => habits.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 255 }).notNull(),
  targetType: mysqlEnum("target_type", ["streak", "count"]).notNull(),
  targetValue: int("target_value").notNull(),
  targetDate: date("target_date").notNull(),
  periodStart: date("period_start"),
  achievedAt: timestamp("achieved_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
});

export type User = typeof users.$inferSelect;
export type Habit = typeof habits.$inferSelect;
export type HabitLog = typeof habitLogs.$inferSelect;
export type Goal = typeof goals.$inferSelect;
```

- [ ] **Step 2: Create `backend/drizzle.config.ts`**

```typescript
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "mysql",
  dbCredentials: {
    host: process.env.DB_HOST ?? "localhost",
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "",
    database: process.env.DB_NAME ?? "habitshaper",
  },
});
```

- [ ] **Step 3: Generate the initial migration**

Run: `cd backend && pnpm drizzle-kit generate`
Expected: a new SQL file appears under `backend/drizzle/` creating all four tables.

- [ ] **Step 4: Commit**

```bash
git add backend/src/db/schema.ts backend/drizzle.config.ts backend/drizzle
git commit -m "feat(backend): add drizzle schema and initial migration"
```

---

### Task 1.4: DB client + programmatic migrator

**Files:**
- Create: `backend/src/db/client.ts`, `backend/src/db/migrate.ts`

- [ ] **Step 1: Create `backend/src/db/client.ts`**

```typescript
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { env } from "../env.js";
import * as schema from "./schema.js";

export const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  connectionLimit: 10,
});

export const db = drizzle(pool, { schema, mode: "default" });
export type DB = typeof db;
```

- [ ] **Step 2: Create `backend/src/db/migrate.ts`**

```typescript
import { migrate } from "drizzle-orm/mysql2/migrator";
import { db, pool } from "./client.js";

export async function runMigrations() {
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("[migrate] migrations applied");
}

// Allow running directly: `tsx src/db/migrate.ts`
const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  runMigrations()
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[migrate] failed", err);
      process.exit(1);
    });
}
```

- [ ] **Step 3: Commit**

```bash
git add backend/src/db/client.ts backend/src/db/migrate.ts
git commit -m "feat(backend): add drizzle client and migration runner"
```

---

## Phase 2 — Stats Library (Pure Logic, TDD)

### Task 2.1: Build streak computation

**Files:**
- Create: `backend/src/lib/stats.ts`
- Test: `backend/src/__tests__/stats.test.ts`

These functions are pure: they take a habit type, a list of `YYYY-MM-DD` log date strings, and a "today" reference date, and return numbers. No DB access — fully unit-testable.

- [ ] **Step 1: Write the failing test**

```typescript
// backend/src/__tests__/stats.test.ts
import { describe, it, expect } from "vitest";
import { buildStreak } from "../lib/stats.js";

const today = "2026-06-05";

describe("buildStreak", () => {
  it("counts consecutive days ending today", () => {
    const logs = ["2026-06-03", "2026-06-04", "2026-06-05"];
    expect(buildStreak(logs, today)).toBe(3);
  });

  it("is 0 when today is not logged", () => {
    const logs = ["2026-06-03", "2026-06-04"];
    expect(buildStreak(logs, today)).toBe(0);
  });

  it("stops at the first gap", () => {
    const logs = ["2026-06-01", "2026-06-04", "2026-06-05"];
    expect(buildStreak(logs, today)).toBe(2);
  });

  it("handles an empty log list", () => {
    expect(buildStreak([], today)).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter backend test src/__tests__/stats.test.ts`
Expected: FAIL — `buildStreak` not exported.

- [ ] **Step 3: Implement in `backend/src/lib/stats.ts`**

```typescript
/** Add `days` to a YYYY-MM-DD string using UTC, returning YYYY-MM-DD. */
export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Count consecutive logged days ending on `today` (inclusive). */
export function buildStreak(logDates: string[], today: string): number {
  const set = new Set(logDates);
  let streak = 0;
  let cursor = today;
  while (set.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter backend test src/__tests__/stats.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/lib/stats.ts backend/src/__tests__/stats.test.ts
git commit -m "feat(backend): add buildStreak computation"
```

---

### Task 2.2: Break (clean) streak computation

**Files:**
- Modify: `backend/src/lib/stats.ts`
- Test: `backend/src/__tests__/stats.test.ts`

For a break habit, a log = a relapse. The clean streak = consecutive days *without* a log ending today, bounded by the habit's creation date (you can't be clean before the habit existed).

- [ ] **Step 1: Add the failing test**

```typescript
// append to stats.test.ts
import { cleanStreak } from "../lib/stats.js";

describe("cleanStreak", () => {
  const createdAt = "2026-06-01";

  it("counts consecutive days with NO relapse ending today", () => {
    const relapses = ["2026-06-02"];
    // clean on 03,04,05 => 3
    expect(cleanStreak(relapses, today, createdAt)).toBe(3);
  });

  it("is 0 when today is a relapse", () => {
    expect(cleanStreak(["2026-06-05"], today, createdAt)).toBe(0);
  });

  it("is bounded by the creation date", () => {
    // no relapses ever; clean since creation 06-01..06-05 inclusive = 5
    expect(cleanStreak([], today, createdAt)).toBe(5);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter backend test src/__tests__/stats.test.ts`
Expected: FAIL — `cleanStreak` not exported.

- [ ] **Step 3: Add implementation to `stats.ts`**

```typescript
/** Count consecutive relapse-free days ending today, bounded by createdAt (inclusive). */
export function cleanStreak(
  relapseDates: string[],
  today: string,
  createdAt: string,
): number {
  const set = new Set(relapseDates);
  let streak = 0;
  let cursor = today;
  while (cursor >= createdAt && !set.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}
```

(String comparison is valid for `YYYY-MM-DD` because the format is lexicographically ordered.)

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter backend test src/__tests__/stats.test.ts`
Expected: PASS (all stats tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/lib/stats.ts backend/src/__tests__/stats.test.ts
git commit -m "feat(backend): add cleanStreak computation"
```

---

### Task 2.3: Weekly & monthly completion rates

**Files:**
- Modify: `backend/src/lib/stats.ts`
- Test: `backend/src/__tests__/stats.test.ts`

- [ ] **Step 1: Add the failing test**

```typescript
// append to stats.test.ts
import { weeklyRate, monthlyRate } from "../lib/stats.js";

describe("weeklyRate", () => {
  it("counts logs in the current ISO week (Mon-Sun) and reports missed", () => {
    // 2026-06-05 is a Friday; ISO week = Mon 2026-06-01 .. Sun 2026-06-07
    const logs = ["2026-06-01", "2026-06-03", "2026-06-05"];
    const r = weeklyRate(logs, today);
    expect(r.completed).toBe(3);
    expect(r.total).toBe(7);
    expect(r.missed).toBe(4);
  });

  it("ignores logs outside the current week", () => {
    const logs = ["2026-05-25", "2026-06-05"];
    expect(weeklyRate(logs, today).completed).toBe(1);
  });
});

describe("monthlyRate", () => {
  it("counts logs in the current calendar month with correct day total", () => {
    // June has 30 days
    const logs = ["2026-06-01", "2026-06-15", "2026-06-30", "2026-05-31"];
    const r = monthlyRate(logs, today);
    expect(r.completed).toBe(3);
    expect(r.total).toBe(30);
    expect(r.missed).toBe(27);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter backend test src/__tests__/stats.test.ts`
Expected: FAIL — `weeklyRate` / `monthlyRate` not exported.

- [ ] **Step 3: Add implementation to `stats.ts`**

```typescript
export interface RateResult {
  completed: number;
  total: number;
  missed: number;
}

/** Monday-based ISO week start (YYYY-MM-DD) for the given date. */
export function isoWeekStart(today: string): string {
  const d = new Date(`${today}T00:00:00Z`);
  const dow = d.getUTCDay(); // 0=Sun..6=Sat
  const offset = dow === 0 ? -6 : 1 - dow; // shift back to Monday
  return addDays(today, offset);
}

export function weeklyRate(logDates: string[], today: string): RateResult {
  const start = isoWeekStart(today);
  const end = addDays(start, 6);
  const completed = logDates.filter((d) => d >= start && d <= end).length;
  return { completed, total: 7, missed: 7 - completed };
}

export function monthlyRate(logDates: string[], today: string): RateResult {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)); // 1-12
  const prefix = today.slice(0, 7); // YYYY-MM
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const completed = logDates.filter((d) => d.startsWith(prefix)).length;
  return { completed, total: daysInMonth, missed: daysInMonth - completed };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter backend test src/__tests__/stats.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/lib/stats.ts backend/src/__tests__/stats.test.ts
git commit -m "feat(backend): add weekly and monthly completion rates"
```

---

### Task 2.4: Goal progress computation

**Files:**
- Modify: `backend/src/lib/stats.ts`
- Test: `backend/src/__tests__/stats.test.ts`

- [ ] **Step 1: Add the failing test**

```typescript
// append to stats.test.ts
import { goalProgress } from "../lib/stats.js";

describe("goalProgress", () => {
  it("streak goal: current streak over target", () => {
    const r = goalProgress(
      { targetType: "streak", targetValue: 10, periodStart: null, targetDate: "2026-12-31" },
      "build",
      ["2026-06-03", "2026-06-04", "2026-06-05"],
      today,
    );
    expect(r.current).toBe(3);
    expect(r.target).toBe(10);
    expect(r.achieved).toBe(false);
  });

  it("build count goal: counts logs within [periodStart, targetDate]", () => {
    const r = goalProgress(
      { targetType: "count", targetValue: 2, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "build",
      ["2026-06-02", "2026-06-04", "2026-05-30"],
      today,
    );
    expect(r.current).toBe(2);
    expect(r.achieved).toBe(true); // build: >= target
  });

  it("break count goal: achieved while relapses stay <= target", () => {
    const r = goalProgress(
      { targetType: "count", targetValue: 3, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "break",
      ["2026-06-02", "2026-06-04"],
      today,
    );
    expect(r.current).toBe(2);
    expect(r.achieved).toBe(true); // break: <= target
  });

  it("break count goal: not achieved once relapses exceed target", () => {
    const r = goalProgress(
      { targetType: "count", targetValue: 1, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "break",
      ["2026-06-02", "2026-06-04"],
      today,
    );
    expect(r.achieved).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter backend test src/__tests__/stats.test.ts`
Expected: FAIL — `goalProgress` not exported.

- [ ] **Step 3: Add implementation to `stats.ts`**

```typescript
export type HabitType = "build" | "break";

export interface GoalSpec {
  targetType: "streak" | "count";
  targetValue: number;
  periodStart: string | null;
  targetDate: string;
}

export interface GoalProgressResult {
  current: number;
  target: number;
  achieved: boolean;
}

export function goalProgress(
  goal: GoalSpec,
  habitType: HabitType,
  logDates: string[],
  today: string,
): GoalProgressResult {
  if (goal.targetType === "streak") {
    const current =
      habitType === "build"
        ? buildStreak(logDates, today)
        : cleanStreak(logDates, today, goal.periodStart ?? today);
    return { current, target: goal.targetValue, achieved: current >= goal.targetValue };
  }

  // count goal: logs within [periodStart, targetDate]
  const start = goal.periodStart ?? "0000-01-01";
  const current = logDates.filter((d) => d >= start && d <= goal.targetDate).length;
  const achieved =
    habitType === "build" ? current >= goal.targetValue : current <= goal.targetValue;
  return { current, target: goal.targetValue, achieved };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter backend test src/__tests__/stats.test.ts`
Expected: PASS (all stats tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/lib/stats.ts backend/src/__tests__/stats.test.ts
git commit -m "feat(backend): add goal progress computation"
```

---

## Phase 3 — Auth Library (TDD)

### Task 3.1: Password hashing + JWT helpers

**Files:**
- Create: `backend/src/lib/auth.ts`
- Test: `backend/src/__tests__/auth.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// backend/src/__tests__/auth.test.ts
import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword, signToken, verifyToken } from "../lib/auth.js";

describe("password hashing", () => {
  it("verifies a correct password and rejects a wrong one", async () => {
    const hash = await hashPassword("hunter2");
    expect(hash).not.toBe("hunter2");
    expect(await verifyPassword("hunter2", hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });
});

describe("jwt", () => {
  it("round-trips a userId", () => {
    const token = signToken({ userId: 42 }, "test-secret", 7);
    expect(verifyToken(token, "test-secret")).toEqual({ userId: 42 });
  });

  it("returns null for a tampered/invalid token", () => {
    expect(verifyToken("not.a.token", "test-secret")).toBeNull();
  });

  it("returns null when verified with the wrong secret", () => {
    const token = signToken({ userId: 1 }, "secret-a", 7);
    expect(verifyToken(token, "secret-b")).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter backend test src/__tests__/auth.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `backend/src/lib/auth.ts`**

```typescript
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

export const SESSION_COOKIE = "hs_session";

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export interface TokenPayload {
  userId: number;
}

export function signToken(payload: TokenPayload, secret: string, ttlDays: number): string {
  return jwt.sign(payload, secret, { expiresIn: `${ttlDays}d` });
}

export function verifyToken(token: string, secret: string): TokenPayload | null {
  try {
    const decoded = jwt.verify(token, secret) as jwt.JwtPayload;
    if (typeof decoded.userId === "number") {
      return { userId: decoded.userId };
    }
    return null;
  } catch {
    return null;
  }
}

/** Serialize the session cookie string with security attributes. */
export function sessionCookie(token: string, ttlDays: number): string {
  const maxAge = ttlDays * 24 * 60 * 60;
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}

export function clearedSessionCookie(): string {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`;
}

/** Extract the session token from a raw Cookie header. */
export function readSessionCookie(cookieHeader: string | null | undefined): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === SESSION_COOKIE) return v.join("=");
  }
  return null;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter backend test src/__tests__/auth.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/lib/auth.ts backend/src/__tests__/auth.test.ts
git commit -m "feat(backend): add password and JWT auth helpers"
```

---

## Phase 4 — tRPC Core & Routers

### Task 4.1: tRPC init, context, and procedures

**Files:**
- Create: `backend/src/trpc/trpc.ts`

The context carries the request/response handles (to read/set cookies), the DB, and — after auth middleware — the `userId`. The auth middleware also **slides the session** by re-setting the cookie on every authenticated call.

- [ ] **Step 1: Create `backend/src/trpc/trpc.ts`**

```typescript
import { initTRPC, TRPCError } from "@trpc/server";
import type { FetchCreateContextFnOptions } from "@trpc/server/adapters/fetch";
import { db } from "../db/client.js";
import { env } from "../env.js";
import {
  readSessionCookie,
  verifyToken,
  signToken,
  sessionCookie,
} from "../lib/auth.js";

export interface Context {
  db: typeof db;
  userId: number | null;
  /** Cookies to attach to the response (Set-Cookie values). */
  resHeaders: Headers;
}

export function createContext(opts: FetchCreateContextFnOptions): Context {
  const cookie = opts.req.headers.get("cookie");
  const token = readSessionCookie(cookie);
  const payload = token ? verifyToken(token, env.JWT_SECRET) : null;
  return {
    db,
    userId: payload?.userId ?? null,
    resHeaders: opts.resHeaders,
  };
}

const t = initTRPC.context<Context>().create();

export const router = t.router;
export const publicProcedure = t.procedure;

/** Requires a valid session. Slides the cookie expiry on every call. */
export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (ctx.userId === null) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  // Sliding session: reissue cookie so an open tab never silently expires.
  const fresh = signToken({ userId: ctx.userId }, env.JWT_SECRET, env.SESSION_TTL_DAYS);
  ctx.resHeaders.append("set-cookie", sessionCookie(fresh, env.SESSION_TTL_DAYS));
  return next({ ctx: { ...ctx, userId: ctx.userId } });
});
```

- [ ] **Step 2: Typecheck**

Run: `cd backend && pnpm tsc --noEmit`
Expected: no errors (routers not yet referenced).

- [ ] **Step 3: Commit**

```bash
git add backend/src/trpc/trpc.ts
git commit -m "feat(backend): add tRPC init, context, sliding-session protectedProcedure"
```

---

### Task 4.2: Auth router

**Files:**
- Create: `backend/src/routers/auth.ts`

- [ ] **Step 1: Create `backend/src/routers/auth.ts`**

```typescript
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { router, publicProcedure, protectedProcedure } from "../trpc/trpc.js";
import { users } from "../db/schema.js";
import {
  hashPassword,
  verifyPassword,
  signToken,
  sessionCookie,
  clearedSessionCookie,
} from "../lib/auth.js";
import { env } from "../env.js";

const credentials = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

function setSession(resHeaders: Headers, userId: number) {
  const token = signToken({ userId }, env.JWT_SECRET, env.SESSION_TTL_DAYS);
  resHeaders.append("set-cookie", sessionCookie(token, env.SESSION_TTL_DAYS));
}

export const authRouter = router({
  register: publicProcedure.input(credentials).mutation(async ({ ctx, input }) => {
    const existing = await ctx.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, input.email));
    if (existing.length > 0) {
      throw new TRPCError({ code: "CONFLICT", message: "Email already registered" });
    }
    const passwordHash = await hashPassword(input.password);
    const [result] = await ctx.db.insert(users).values({ email: input.email, passwordHash });
    const userId = result.insertId;
    setSession(ctx.resHeaders, userId);
    return { user: { id: userId, email: input.email } };
  }),

  login: publicProcedure.input(credentials).mutation(async ({ ctx, input }) => {
    const [user] = await ctx.db.select().from(users).where(eq(users.email, input.email));
    if (!user || !(await verifyPassword(input.password, user.passwordHash))) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid email or password" });
    }
    setSession(ctx.resHeaders, user.id);
    return { user: { id: user.id, email: user.email } };
  }),

  me: protectedProcedure.query(async ({ ctx }) => {
    const [user] = await ctx.db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.id, ctx.userId));
    if (!user) throw new TRPCError({ code: "UNAUTHORIZED" });
    return { user };
  }),

  logout: publicProcedure.mutation(({ ctx }) => {
    ctx.resHeaders.append("set-cookie", clearedSessionCookie());
    return;
  }),
});
```

- [ ] **Step 2: Commit**

```bash
git add backend/src/routers/auth.ts
git commit -m "feat(backend): add auth router (register/login/me/logout)"
```

---

### Task 4.3: Habits router with computed stats

**Files:**
- Create: `backend/src/routers/habits.ts`

- [ ] **Step 1: Create `backend/src/routers/habits.ts`**

```typescript
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, eq, isNull } from "drizzle-orm";
import { router, protectedProcedure } from "../trpc/trpc.js";
import { habits, habitLogs, goals } from "../db/schema.js";
import {
  buildStreak,
  cleanStreak,
  weeklyRate,
  monthlyRate,
  goalProgress,
} from "../lib/stats.js";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Load all log date strings (YYYY-MM-DD) for a habit. */
async function loadLogDates(db: any, habitId: number): Promise<string[]> {
  const rows = await db
    .select({ d: habitLogs.loggedDate })
    .from(habitLogs)
    .where(eq(habitLogs.habitId, habitId));
  // drizzle returns `date` columns as JS Date or string depending on driver; normalize.
  return rows.map((r: any) =>
    typeof r.d === "string" ? r.d : new Date(r.d).toISOString().slice(0, 10),
  );
}

/** Ensure the habit belongs to the current user; returns it or throws. */
async function requireOwnHabit(ctx: any, habitId: number) {
  const [habit] = await ctx.db
    .select()
    .from(habits)
    .where(and(eq(habits.id, habitId), eq(habits.userId, ctx.userId)));
  if (!habit) throw new TRPCError({ code: "NOT_FOUND" });
  return habit;
}

function computeStreak(type: "build" | "break", logs: string[], createdAt: string, t: string) {
  return type === "build" ? buildStreak(logs, t) : cleanStreak(logs, t, createdAt);
}

export const habitsRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select()
      .from(habits)
      .where(and(eq(habits.userId, ctx.userId), isNull(habits.archivedAt)));
    const t = today();
    return Promise.all(
      rows.map(async (h) => {
        const logs = await loadLogDates(ctx.db, h.id);
        const createdAt = new Date(h.createdAt).toISOString().slice(0, 10);
        return {
          ...h,
          streak: computeStreak(h.type, logs, createdAt, t),
          weekly: weeklyRate(logs, t),
          monthly: monthlyRate(logs, t),
        };
      }),
    );
  }),

  getById: protectedProcedure.input(z.object({ id: z.number() })).query(async ({ ctx, input }) => {
    const habit = await requireOwnHabit(ctx, input.id);
    const logs = await loadLogDates(ctx.db, habit.id);
    const t = today();
    const createdAt = new Date(habit.createdAt).toISOString().slice(0, 10);
    const habitGoals = await ctx.db.select().from(goals).where(eq(goals.habitId, habit.id));
    return {
      ...habit,
      logDates: logs,
      streak: computeStreak(habit.type, logs, createdAt, t),
      weekly: weeklyRate(logs, t),
      monthly: monthlyRate(logs, t),
      goals: habitGoals.map((g) => {
        const ps = g.periodStart
          ? new Date(g.periodStart).toISOString().slice(0, 10)
          : null;
        const td = new Date(g.targetDate).toISOString().slice(0, 10);
        return {
          ...g,
          progress: goalProgress(
            { targetType: g.targetType, targetValue: g.targetValue, periodStart: ps, targetDate: td },
            habit.type,
            logs,
            t,
          ),
        };
      }),
    };
  }),

  create: protectedProcedure
    .input(z.object({ name: z.string().min(1).max(255), type: z.enum(["build", "break"]) }))
    .mutation(async ({ ctx, input }) => {
      const [res] = await ctx.db
        .insert(habits)
        .values({ userId: ctx.userId, name: input.name, type: input.type });
      const [created] = await ctx.db.select().from(habits).where(eq(habits.id, res.insertId));
      return created;
    }),

  update: protectedProcedure
    .input(z.object({ id: z.number(), name: z.string().min(1).max(255) }))
    .mutation(async ({ ctx, input }) => {
      await requireOwnHabit(ctx, input.id);
      // type is immutable by design — only name is editable.
      await ctx.db.update(habits).set({ name: input.name }).where(eq(habits.id, input.id));
      const [updated] = await ctx.db.select().from(habits).where(eq(habits.id, input.id));
      return updated;
    }),

  archive: protectedProcedure.input(z.object({ id: z.number() })).mutation(async ({ ctx, input }) => {
    await requireOwnHabit(ctx, input.id);
    await ctx.db.update(habits).set({ archivedAt: new Date() }).where(eq(habits.id, input.id));
    const [archived] = await ctx.db.select().from(habits).where(eq(habits.id, input.id));
    return archived;
  }),
});
```

- [ ] **Step 2: Typecheck**

Run: `cd backend && pnpm tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add backend/src/routers/habits.ts
git commit -m "feat(backend): add habits router with computed streaks and rates"
```

---

### Task 4.4: HabitLogs router (toggle)

**Files:**
- Create: `backend/src/routers/habitLogs.ts`

- [ ] **Step 1: Create `backend/src/routers/habitLogs.ts`**

```typescript
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { router, protectedProcedure } from "../trpc/trpc.js";
import { habits, habitLogs } from "../db/schema.js";

export const habitLogsRouter = router({
  toggle: protectedProcedure
    .input(z.object({ habitId: z.number(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
    .mutation(async ({ ctx, input }) => {
      // ownership check
      const [habit] = await ctx.db
        .select({ id: habits.id })
        .from(habits)
        .where(and(eq(habits.id, input.habitId), eq(habits.userId, ctx.userId)));
      if (!habit) throw new TRPCError({ code: "NOT_FOUND" });

      const existing = await ctx.db
        .select({ id: habitLogs.id })
        .from(habitLogs)
        .where(and(eq(habitLogs.habitId, input.habitId), eq(habitLogs.loggedDate, input.date)));

      if (existing.length > 0) {
        await ctx.db.delete(habitLogs).where(eq(habitLogs.id, existing[0].id));
        return { logged: false };
      }
      await ctx.db.insert(habitLogs).values({ habitId: input.habitId, loggedDate: input.date });
      return { logged: true };
    }),
});
```

- [ ] **Step 2: Commit**

```bash
git add backend/src/routers/habitLogs.ts
git commit -m "feat(backend): add habitLogs toggle router"
```

---

### Task 4.5: Goals router

**Files:**
- Create: `backend/src/routers/goals.ts`

- [ ] **Step 1: Create `backend/src/routers/goals.ts`**

```typescript
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray } from "drizzle-orm";
import { router, protectedProcedure } from "../trpc/trpc.js";
import { habits, goals } from "../db/schema.js";

const goalInput = z.object({
  habitId: z.number(),
  title: z.string().min(1).max(255),
  targetType: z.enum(["streak", "count"]),
  targetValue: z.number().int().positive(),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

async function requireOwnHabit(ctx: any, habitId: number) {
  const [habit] = await ctx.db
    .select({ id: habits.id })
    .from(habits)
    .where(and(eq(habits.id, habitId), eq(habits.userId, ctx.userId)));
  if (!habit) throw new TRPCError({ code: "NOT_FOUND" });
}

async function requireOwnGoal(ctx: any, goalId: number) {
  const [row] = await ctx.db
    .select({ goalId: goals.id, userId: habits.userId })
    .from(goals)
    .innerJoin(habits, eq(goals.habitId, habits.id))
    .where(eq(goals.id, goalId));
  if (!row || row.userId !== ctx.userId) throw new TRPCError({ code: "NOT_FOUND" });
}

export const goalsRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const userHabits = await ctx.db
      .select({ id: habits.id })
      .from(habits)
      .where(eq(habits.userId, ctx.userId));
    const ids = userHabits.map((h) => h.id);
    if (ids.length === 0) return [];
    return ctx.db.select().from(goals).where(inArray(goals.habitId, ids));
  }),

  listByHabit: protectedProcedure
    .input(z.object({ habitId: z.number() }))
    .query(async ({ ctx, input }) => {
      await requireOwnHabit(ctx, input.habitId);
      return ctx.db.select().from(goals).where(eq(goals.habitId, input.habitId));
    }),

  create: protectedProcedure.input(goalInput).mutation(async ({ ctx, input }) => {
    await requireOwnHabit(ctx, input.habitId);
    if (input.targetType === "count" && !input.periodStart) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "count goals require periodStart" });
    }
    const [res] = await ctx.db.insert(goals).values({
      habitId: input.habitId,
      title: input.title,
      targetType: input.targetType,
      targetValue: input.targetValue,
      targetDate: input.targetDate,
      periodStart: input.periodStart ?? null,
    });
    const [created] = await ctx.db.select().from(goals).where(eq(goals.id, res.insertId));
    return created;
  }),

  update: protectedProcedure
    .input(goalInput.partial().extend({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await requireOwnGoal(ctx, input.id);
      const { id, habitId, ...rest } = input;
      await ctx.db.update(goals).set(rest).where(eq(goals.id, id));
      const [updated] = await ctx.db.select().from(goals).where(eq(goals.id, id));
      return updated;
    }),

  delete: protectedProcedure.input(z.object({ id: z.number() })).mutation(async ({ ctx, input }) => {
    await requireOwnGoal(ctx, input.id);
    await ctx.db.delete(goals).where(eq(goals.id, input.id));
    return;
  }),
});
```

- [ ] **Step 2: Commit**

```bash
git add backend/src/routers/goals.ts
git commit -m "feat(backend): add goals router"
```

---

### Task 4.6: Root router + Hono server entry

**Files:**
- Create: `backend/src/trpc/router.ts`, `backend/src/index.ts`

- [ ] **Step 1: Create `backend/src/trpc/router.ts`**

```typescript
import { router } from "./trpc.js";
import { authRouter } from "../routers/auth.js";
import { habitsRouter } from "../routers/habits.js";
import { habitLogsRouter } from "../routers/habitLogs.js";
import { goalsRouter } from "../routers/goals.js";

export const appRouter = router({
  auth: authRouter,
  habits: habitsRouter,
  habitLogs: habitLogsRouter,
  goals: goalsRouter,
});

export type AppRouter = typeof appRouter;
```

- [ ] **Step 2: Create `backend/src/index.ts`**

```typescript
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { trpcServer } from "@hono/trpc-server";
import { appRouter } from "./trpc/router.js";
import { createContext } from "./trpc/trpc.js";
import { env } from "./env.js";

const app = new Hono();

app.use(
  "*",
  cors({
    origin: env.CORS_ORIGIN,
    credentials: true,
  }),
);

app.get("/health", (c) => c.json({ ok: true }));

app.use(
  "/trpc/*",
  trpcServer({
    router: appRouter,
    createContext: (opts) => createContext(opts),
  }),
);

serve({ fetch: app.fetch, port: env.BACKEND_PORT }, (info) => {
  console.log(`[server] listening on :${info.port}`);
});
```

- [ ] **Step 3: Typecheck**

Run: `cd backend && pnpm tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add backend/src/trpc/router.ts backend/src/index.ts
git commit -m "feat(backend): wire root router and Hono server with CORS"
```

---

### Task 4.7: Router integration tests against MySQL

**Files:**
- Create: `backend/src/__tests__/routers.test.ts`

This test exercises the full stack (auth → habits → logs → goals) using a real MySQL connection. It is gated on `TEST_DB_URL` being set so unit tests still run without a DB. Run it after `docker compose up db` (Phase 7) or any reachable MySQL.

- [ ] **Step 1: Write the integration test**

```typescript
// backend/src/__tests__/routers.test.ts
import { describe, it, expect, beforeAll } from "vitest";
import { appRouter } from "../trpc/router.js";
import { createContext } from "../trpc/trpc.js";

const RUN = !!process.env.TEST_DB_URL;
const maybe = RUN ? describe : describe.skip;

/** Build a caller with a fresh resHeaders and optional pre-set userId via cookie. */
function caller(cookie?: string) {
  const resHeaders = new Headers();
  const req = new Request("http://test/trpc", {
    headers: cookie ? { cookie } : {},
  });
  const ctx = createContext({ req, resHeaders } as any);
  return { caller: appRouter.createCaller(ctx), resHeaders };
}

function sessionFrom(resHeaders: Headers): string {
  const setCookie = resHeaders.get("set-cookie")!;
  return setCookie.split(";")[0]; // hs_session=<token>
}

maybe("router integration", () => {
  const email = `t${Date.now()}@example.com`;
  let cookie = "";

  it("registers and sets a session cookie", async () => {
    const { caller: c, resHeaders } = caller();
    const res = await c.auth.register({ email, password: "password123" });
    expect(res.user.email).toBe(email);
    cookie = sessionFrom(resHeaders);
    expect(cookie).toContain("hs_session=");
  });

  it("rejects habit listing without a session", async () => {
    const { caller: c } = caller();
    await expect(c.habits.list()).rejects.toThrow();
  });

  it("creates a habit, toggles a log, and reflects the streak", async () => {
    const { caller: c } = caller(cookie);
    const habit = await c.habits.create({ name: "Meditate", type: "build" });
    const today = new Date().toISOString().slice(0, 10);
    const toggled = await c.habitLogs.toggle({ habitId: habit.id, date: today });
    expect(toggled.logged).toBe(true);
    const detail = await c.habits.getById({ id: habit.id });
    expect(detail.streak).toBe(1);
  });

  it("creates and lists a goal", async () => {
    const { caller: c } = caller(cookie);
    const habit = await c.habits.create({ name: "Read", type: "build" });
    const goal = await c.goals.create({
      habitId: habit.id,
      title: "30-day streak",
      targetType: "streak",
      targetValue: 30,
      targetDate: "2026-12-31",
    });
    const all = await c.goals.list();
    expect(all.some((g) => g.id === goal.id)).toBe(true);
  });
});
```

- [ ] **Step 2: Run unit suite to confirm skip behavior**

Run: `pnpm --filter backend test`
Expected: PASS — integration block SKIPPED (no `TEST_DB_URL`), all unit tests green.

- [ ] **Step 3: Commit**

```bash
git add backend/src/__tests__/routers.test.ts
git commit -m "test(backend): add gated router integration tests"
```

---

## Phase 5 — Seed Data

### Task 5.1: Idempotent seed script

**Files:**
- Create: `backend/src/db/seed.ts`

- [ ] **Step 1: Create `backend/src/db/seed.ts`**

```typescript
import { eq } from "drizzle-orm";
import { db, pool } from "./client.js";
import { users, habits, habitLogs, goals } from "./schema.js";
import { hashPassword } from "../lib/auth.js";
import { addDays } from "../lib/stats.js";

const DEMO_EMAIL = "demo@example.com";

export async function seed() {
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, DEMO_EMAIL));
  if (existing) {
    console.log("[seed] demo user already exists, skipping");
    return;
  }

  const passwordHash = await hashPassword("password123");
  const [userRes] = await db.insert(users).values({ email: DEMO_EMAIL, passwordHash });
  const userId = userRes.insertId;

  const today = new Date().toISOString().slice(0, 10);

  // --- Build habits ---
  const buildDefs = [
    { name: "Meditate", missed: [5, 12] },
    { name: "Exercise", missed: [3, 8, 9] },
    { name: "Read", missed: [1] },
  ];
  for (const def of buildDefs) {
    const [hr] = await db.insert(habits).values({ userId, name: def.name, type: "build" });
    const habitId = hr.insertId;
    for (let i = 0; i < 30; i++) {
      if (def.missed.includes(i)) continue;
      await db.insert(habitLogs).values({ habitId, loggedDate: addDays(today, -i) });
    }
    await db.insert(goals).values({
      habitId,
      title: `${def.name} 14-day streak`,
      targetType: "streak",
      targetValue: 14,
      targetDate: addDays(today, 30),
    });
    await db.insert(goals).values({
      habitId,
      title: `${def.name} 20 times this month`,
      targetType: "count",
      targetValue: 20,
      periodStart: addDays(today, -29),
      targetDate: addDays(today, 1),
    });
  }

  // --- Break habits (logs = relapses) ---
  const breakDefs = [
    { name: "Doomscrolling", relapses: [4, 11] },
    { name: "Junk Food", relapses: [7] },
  ];
  for (const def of breakDefs) {
    const [hr] = await db.insert(habits).values({ userId, name: def.name, type: "break" });
    const habitId = hr.insertId;
    for (const r of def.relapses) {
      await db.insert(habitLogs).values({ habitId, loggedDate: addDays(today, -r) });
    }
    await db.insert(goals).values({
      habitId,
      title: `${def.name}: stay clean 10 days`,
      targetType: "streak",
      targetValue: 10,
      periodStart: addDays(today, -29),
      targetDate: addDays(today, 20),
    });
    await db.insert(goals).values({
      habitId,
      title: `${def.name}: max 3 relapses this month`,
      targetType: "count",
      targetValue: 3,
      periodStart: addDays(today, -29),
      targetDate: addDays(today, 1),
    });
  }

  console.log("[seed] demo data created for", DEMO_EMAIL);
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  seed()
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[seed] failed", err);
      process.exit(1);
    });
}
```

- [ ] **Step 2: Typecheck**

Run: `cd backend && pnpm tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add backend/src/db/seed.ts
git commit -m "feat(backend): add idempotent demo seed script"
```

---

## Phase 6 — Frontend

### Task 6.1: Vite + React + TS scaffold

**Files:**
- Create: `frontend/package.json`, `frontend/tsconfig.json`, `frontend/vite.config.ts`, `frontend/index.html`, `frontend/src/main.tsx`, `frontend/src/index.css`

- [ ] **Step 1: Create `frontend/package.json`**

```json
{
  "name": "frontend",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "@tanstack/react-query": "^5.62.0",
    "@tanstack/react-router": "^1.87.0",
    "@trpc/client": "^11.0.0",
    "@trpc/react-query": "^11.0.0",
    "@trpc/server": "^11.0.0",
    "@hookform/resolvers": "^3.9.1",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "lucide-react": "^0.468.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-hook-form": "^7.54.2",
    "tailwind-merge": "^2.5.5",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@tanstack/router-plugin": "^1.87.0",
    "@types/react": "^18.3.12",
    "@types/react-dom": "^18.3.1",
    "@vitejs/plugin-react": "^4.3.4",
    "autoprefixer": "^10.4.20",
    "postcss": "^8.4.49",
    "tailwindcss": "^3.4.16",
    "typescript": "^5.7.2",
    "vite": "^6.0.3"
  }
}
```

- [ ] **Step 2: Create `frontend/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "noEmit": true,
    "baseUrl": ".",
    "paths": {
      "@/*": ["./src/*"],
      "@backend/*": ["../backend/src/*"]
    }
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Create `frontend/vite.config.ts`**

```typescript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { TanStackRouterVite } from "@tanstack/router-plugin/vite";
import path from "node:path";

export default defineConfig({
  plugins: [TanStackRouterVite(), react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@backend": path.resolve(__dirname, "../backend/src"),
    },
  },
  server: {
    host: true,
    port: 5173,
  },
});
```

- [ ] **Step 4: Create `frontend/index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Habit Shaper</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 5: Create `frontend/src/index.css`** (Tailwind + shadcn base tokens)

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

:root {
  --background: 0 0% 100%;
  --foreground: 222.2 84% 4.9%;
  --primary: 222.2 47.4% 11.2%;
  --primary-foreground: 210 40% 98%;
  --muted: 210 40% 96.1%;
  --muted-foreground: 215.4 16.3% 46.9%;
  --border: 214.3 31.8% 91.4%;
  --radius: 0.5rem;
}

body {
  @apply bg-background text-foreground;
}
```

- [ ] **Step 6: Create `frontend/src/main.tsx`** (placeholder router mount; finalized in 6.4)

```tsx
import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <div className="p-8">Habit Shaper — bootstrapping…</div>
  </React.StrictMode>,
);
```

- [ ] **Step 7: Install and verify dev server boots**

Run: `pnpm install && pnpm --filter frontend dev`
Expected: Vite serves on `http://localhost:5173` showing the placeholder. Stop with Ctrl-C.

- [ ] **Step 8: Commit**

```bash
git add frontend/package.json frontend/tsconfig.json frontend/vite.config.ts frontend/index.html frontend/src/main.tsx frontend/src/index.css pnpm-lock.yaml
git commit -m "chore(frontend): scaffold Vite + React + TS"
```

---

### Task 6.2: Tailwind + shadcn/ui setup

**Files generated by shadcn CLI:**
- `frontend/tailwind.config.ts`, `frontend/postcss.config.js`, `frontend/components.json`, `frontend/src/lib/utils.ts`, `frontend/src/components/ui/button.tsx`, `frontend/src/components/ui/card.tsx`, `frontend/src/components/ui/input.tsx`, `frontend/src/components/ui/label.tsx`, `frontend/src/components/ui/form.tsx`, `frontend/src/components/ui/select.tsx`, `frontend/src/components/ui/progress.tsx`, `frontend/src/components/ui/badge.tsx`

- [ ] **Step 1: Run shadcn init**

Run from the `frontend/` directory:
```bash
cd frontend && pnpm dlx shadcn@latest init
```
When prompted, choose:
- Style: **Default**
- Base color: **Slate**
- CSS variables: **Yes**

This generates `components.json`, updates `tailwind.config.ts`, injects CSS variables into `src/index.css`, and creates `src/lib/utils.ts`.

- [ ] **Step 2: Add components**

```bash
pnpm dlx shadcn@latest add button card input label form select progress badge
```

Expected: `src/components/ui/` now contains `button.tsx`, `card.tsx`, `input.tsx`, `label.tsx`, `form.tsx`, `select.tsx`, `progress.tsx`, `badge.tsx`.

- [ ] **Step 3: Verify Tailwind content path**

Open `frontend/tailwind.config.ts` and confirm the `content` array includes `"./src/**/*.{ts,tsx}"`. shadcn may generate it correctly already; fix it if not.

- [ ] **Step 4: Commit**

```bash
cd .. && git add frontend/tailwind.config.ts frontend/postcss.config.js frontend/components.json frontend/src/lib/utils.ts frontend/src/components/ui frontend/src/index.css
git commit -m "chore(frontend): init shadcn/ui and add button, card, input, label"
```

---

### Task 6.3: tRPC client wired to backend types

**Files:**
- Create: `frontend/src/lib/trpc.ts`

- [ ] **Step 1: Create `frontend/src/lib/trpc.ts`**

```typescript
import { createTRPCReact } from "@trpc/react-query";
import { httpBatchLink, TRPCClientError } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import type { TRPCLink } from "@trpc/client";
import type { AppRouter } from "@backend/trpc/router";

export const trpc = createTRPCReact<AppRouter>();

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

/**
 * Intercepts UNAUTHORIZED responses (expired/absent session) and redirects to /login.
 * Covers mid-session mutation failures that ProtectedRoute's load-time check can't catch.
 * Uses a hard location change to stay decoupled from the router instance.
 */
const authRedirectLink: TRPCLink<AppRouter> = () => {
  return ({ next, op }) =>
    observable((observer) => {
      const unsub = next(op).subscribe({
        next: (v) => observer.next(v),
        complete: () => observer.complete(),
        error: (err) => {
          if (
            err instanceof TRPCClientError &&
            err.data?.code === "UNAUTHORIZED" &&
            // don't bounce on the initial auth.me probe or explicit auth calls
            !op.path.startsWith("auth.")
          ) {
            if (window.location.pathname !== "/login") {
              window.location.href = "/login";
            }
          }
          observer.error(err);
        },
      });
      return unsub;
    });
};

export function makeTrpcClient() {
  return trpc.createClient({
    links: [
      authRedirectLink,
      httpBatchLink({
        url: `${API_URL}/trpc`,
        // send/receive the httpOnly session cookie
        fetch(url, options) {
          return fetch(url, { ...options, credentials: "include" });
        },
      }),
    ],
  });
}
```

- [ ] **Step 2: Typecheck**

Run: `pnpm --filter frontend exec tsc --noEmit`
Expected: no errors — `AppRouter` resolves via the `@backend` alias.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/lib/trpc.ts
git commit -m "feat(frontend): add typed tRPC client with cookie credentials"
```

---

### Task 6.4: Router root, providers, and auth gating

**Files:**
- Create: `frontend/src/routes/__root.tsx`, `frontend/src/components/Nav.tsx`, `frontend/src/components/ProtectedRoute.tsx`
- Rewrite: `frontend/src/main.tsx`

- [ ] **Step 1: Create `frontend/src/routes/__root.tsx`**

```tsx
import { createRootRoute, Outlet } from "@tanstack/react-router";
import { Nav } from "@/components/Nav";

export const Route = createRootRoute({
  component: () => (
    <div className="min-h-screen">
      <Nav />
      <main className="max-w-4xl mx-auto p-6">
        <Outlet />
      </main>
    </div>
  ),
});
```

- [ ] **Step 2: Create `frontend/src/components/Nav.tsx`**

```tsx
import { Link, useNavigate } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";

export function Nav() {
  const navigate = useNavigate();
  const me = trpc.auth.me.useQuery(undefined, { retry: false });
  const logout = trpc.auth.logout.useMutation({
    onSuccess: () => {
      me.remove();
      navigate({ to: "/login" });
    },
  });

  if (!me.data) return null; // hide nav when logged out

  return (
    <nav className="border-b border-border">
      <div className="max-w-4xl mx-auto px-6 h-14 flex items-center gap-6">
        <Link to="/" className="font-semibold">Habit Shaper</Link>
        <Link to="/" className="[&.active]:font-medium">Dashboard</Link>
        <Link to="/habits" className="[&.active]:font-medium">Habits</Link>
        <Link to="/goals" className="[&.active]:font-medium">Goals</Link>
        <Button variant="ghost" size="sm" className="ml-auto" onClick={() => logout.mutate()}>
          Logout
        </Button>
      </div>
    </nav>
  );
}
```

- [ ] **Step 3: Create `frontend/src/components/ProtectedRoute.tsx`**

```tsx
import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const me = trpc.auth.me.useQuery(undefined, { retry: false });

  useEffect(() => {
    if (me.isError) navigate({ to: "/login" });
  }, [me.isError, navigate]);

  if (me.isLoading) return <div className="text-muted-foreground">Loading…</div>;
  if (!me.data) return null;
  return <>{children}</>;
}
```

- [ ] **Step 4: Rewrite `frontend/src/main.tsx`**

```tsx
import React, { useState } from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { trpc, makeTrpcClient } from "@/lib/trpc";
import { routeTree } from "./routeTree.gen";
import "./index.css";

const router = createRouter({ routeTree });
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

function App() {
  const [queryClient] = useState(() => new QueryClient());
  const [trpcClient] = useState(() => makeTrpcClient());
  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </trpc.Provider>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
```

- [ ] **Step 5: Commit**

```bash
git add frontend/src/routes/__root.tsx frontend/src/components/Nav.tsx frontend/src/components/ProtectedRoute.tsx frontend/src/main.tsx
git commit -m "feat(frontend): add router root, providers, nav, auth gating"
```

---

### Task 6.5: Login & Register pages

**Files:**
- Create: `frontend/src/routes/login.tsx`, `frontend/src/routes/register.tsx`

- [ ] **Step 1: Create `frontend/src/routes/login.tsx`**

```tsx
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

export const Route = createFileRoute("/login")({ component: LoginPage });

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});
type FormValues = z.infer<typeof schema>;

function LoginPage() {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "demo@example.com", password: "password123" },
  });
  const login = trpc.auth.login.useMutation({
    onSuccess: async () => {
      await utils.auth.me.invalidate();
      navigate({ to: "/" });
    },
  });

  return (
    <div className="max-w-sm mx-auto mt-16">
      <Card>
        <CardHeader><CardTitle>Log in</CardTitle></CardHeader>
        <CardContent>
          <Form {...form}>
            <form className="space-y-4" onSubmit={form.handleSubmit((data) => login.mutate(data))}>
              <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl><Input type="email" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="password" render={({ field }) => (
                <FormItem>
                  <FormLabel>Password</FormLabel>
                  <FormControl><Input type="password" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              {login.error && <p className="text-sm text-red-600">{login.error.message}</p>}
              <Button type="submit" className="w-full" disabled={login.isPending}>
                {login.isPending ? "Logging in…" : "Log in"}
              </Button>
            </form>
          </Form>
          <p className="text-sm text-muted-foreground mt-4">
            No account? <Link to="/register" className="underline">Register</Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
```

- [ ] **Step 2: Create `frontend/src/routes/register.tsx`**

```tsx
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

export const Route = createFileRoute("/register")({ component: RegisterPage });

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});
type FormValues = z.infer<typeof schema>;

function RegisterPage() {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const form = useForm<FormValues>({ resolver: zodResolver(schema) });
  const registerMutation = trpc.auth.register.useMutation({
    onSuccess: async () => {
      await utils.auth.me.invalidate();
      navigate({ to: "/" });
    },
  });

  return (
    <div className="max-w-sm mx-auto mt-16">
      <Card>
        <CardHeader><CardTitle>Create account</CardTitle></CardHeader>
        <CardContent>
          <Form {...form}>
            <form className="space-y-4" onSubmit={form.handleSubmit((data) => registerMutation.mutate(data))}>
              <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl><Input type="email" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="password" render={({ field }) => (
                <FormItem>
                  <FormLabel>Password</FormLabel>
                  <FormControl><Input type="password" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              {registerMutation.error && <p className="text-sm text-red-600">{registerMutation.error.message}</p>}
              <Button type="submit" className="w-full" disabled={registerMutation.isPending}>
                {registerMutation.isPending ? "Creating…" : "Register"}
              </Button>
            </form>
          </Form>
          <p className="text-sm text-muted-foreground mt-4">
            Have an account? <Link to="/login" className="underline">Log in</Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
```

- [ ] **Step 3: Verify routes compile (dev server regenerates routeTree)**

Run: `pnpm --filter frontend dev` then open `http://localhost:5173/login`. Ctrl-C after confirming render.
Expected: login form renders. (Backend may be down — that's fine; just checking render.)

- [ ] **Step 4: Commit**

```bash
git add frontend/src/routes/login.tsx frontend/src/routes/register.tsx
git commit -m "feat(frontend): add login and register pages"
```

---

### Task 6.6: Dashboard with today-toggle

**Files:**
- Create: `frontend/src/routes/index.tsx`, `frontend/src/components/HabitCard.tsx`

- [ ] **Step 1: Create `frontend/src/components/HabitCard.tsx`**

```tsx
import { Link } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface Props {
  habit: {
    id: number;
    name: string;
    type: "build" | "break";
    streak: number;
  };
  today: string;
  loggedToday: boolean;
}

export function HabitCard({ habit, today, loggedToday }: Props) {
  const utils = trpc.useUtils();
  const toggle = trpc.habitLogs.toggle.useMutation({
    onSuccess: () => {
      utils.habits.list.invalidate();
      utils.habits.getById.invalidate({ id: habit.id });
    },
  });

  const streakLabel = habit.type === "build" ? "day streak" : "days clean";
  const actionLabel =
    habit.type === "build"
      ? loggedToday ? "Completed ✓" : "Mark complete"
      : loggedToday ? "Relapsed today" : "Mark relapse";

  return (
    <Card>
      <CardContent className="flex items-center justify-between py-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link to="/habits/$habitId" params={{ habitId: String(habit.id) }} className="font-medium hover:underline">
              {habit.name}
            </Link>
            <Badge variant={habit.type === "build" ? "default" : "destructive"}>{habit.type}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {habit.streak} {streakLabel}
          </p>
        </div>
        <Button
          variant={loggedToday ? "outline" : "default"}
          size="sm"
          disabled={toggle.isPending}
          onClick={() => toggle.mutate({ habitId: habit.id, date: today })}
        >
          {actionLabel}
        </Button>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 2: Create `frontend/src/routes/index.tsx`**

```tsx
import { createFileRoute } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { HabitCard } from "@/components/HabitCard";

export const Route = createFileRoute("/")({ component: DashboardPage });

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function Dashboard() {
  const today = todayStr();
  const habits = trpc.habits.list.useQuery();
  // Per-habit "logged today" needs the detail; for the list we approximate via getById cache.
  // Simpler: fetch each habit's detail lazily is overkill — instead the list query can be
  // extended, but to stay DRY we read loggedToday from a dedicated map below.

  if (habits.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!habits.data || habits.data.length === 0)
    return <p className="text-muted-foreground">No habits yet. Create one under Habits.</p>;

  const build = habits.data.filter((h) => h.type === "build");
  const breaks = habits.data.filter((h) => h.type === "break");

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-semibold mb-3">Building</h2>
        <div className="space-y-3">
          {build.map((h) => (
            <HabitCard key={h.id} habit={h} today={today} loggedToday={h.weekly.completed > 0 && isLoggedToday(h, today)} />
          ))}
        </div>
      </section>
      <section>
        <h2 className="text-lg font-semibold mb-3">Breaking</h2>
        <div className="space-y-3">
          {breaks.map((h) => (
            <HabitCard key={h.id} habit={h} today={today} loggedToday={isLoggedToday(h, today)} />
          ))}
        </div>
      </section>
    </div>
  );
}

// The list endpoint returns streak/weekly/monthly but not raw logs. For an accurate
// "logged today" indicator without an extra round-trip, derive from streak:
// a build habit with streak >= 1 is logged today; a break habit logged today has streak 0
// AND a relapse today — which the list can't distinguish. To keep it correct and simple,
// we treat the toggle as source of truth and refetch on mutate. For initial paint:
function isLoggedToday(h: { type: "build" | "break"; streak: number }, _today: string): boolean {
  return h.type === "build" ? h.streak >= 1 : false;
}

function DashboardPage() {
  return (
    <ProtectedRoute>
      <Dashboard />
    </ProtectedRoute>
  );
}
```

> **Note for implementer:** the `loggedToday` heuristic above is imperfect for break habits. The clean fix is to add `loggedToday: boolean` to the `habits.list` payload. Do that now: in `backend/src/routers/habits.ts` `list`, compute `loggedToday: logs.includes(t)` and return it; then simplify this component to read `h.loggedToday`. Add it as Step 3 below.

- [ ] **Step 3: Add `loggedToday` to backend `habits.list` and simplify the component**

In `backend/src/routers/habits.ts`, inside `list`'s mapped return object, add:

```typescript
        loggedToday: logs.includes(t),
```

Then in `frontend/src/routes/index.tsx`, replace the two `HabitCard` usages and delete `isLoggedToday`:

```tsx
{build.map((h) => (
  <HabitCard key={h.id} habit={h} today={today} loggedToday={h.loggedToday} />
))}
```
```tsx
{breaks.map((h) => (
  <HabitCard key={h.id} habit={h} today={today} loggedToday={h.loggedToday} />
))}
```

- [ ] **Step 4: Typecheck both packages**

Run: `pnpm --filter backend exec tsc --noEmit && pnpm --filter frontend exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add backend/src/routers/habits.ts frontend/src/routes/index.tsx frontend/src/components/HabitCard.tsx
git commit -m "feat(frontend): add dashboard with today-toggle; add loggedToday to habits.list"
```

---

### Task 6.7: Habits list + create + edit pages

**Files:**
- Create: `frontend/src/routes/habits.index.tsx`, `frontend/src/routes/habits.new.tsx`, `frontend/src/routes/habits.$habitId.edit.tsx`

- [ ] **Step 1: Create `frontend/src/routes/habits.index.tsx`**

```tsx
import { createFileRoute, Link } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const Route = createFileRoute("/habits/")({ component: () => (
  <ProtectedRoute><HabitsList /></ProtectedRoute>
) });

function HabitsList() {
  const habits = trpc.habits.list.useQuery();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Habits</h1>
        <Link to="/habits/new"><Button size="sm">New habit</Button></Link>
      </div>
      {habits.data?.map((h) => (
        <Card key={h.id}>
          <CardContent className="flex items-center justify-between">
            <Link to="/habits/$habitId" params={{ habitId: String(h.id) }} className="font-medium hover:underline">
              {h.name} <span className="text-xs text-muted-foreground">({h.type})</span>
            </Link>
            <div className="text-sm text-muted-foreground">
              Streak {h.streak} · Week {h.weekly.completed}/7 · Month {h.monthly.completed}/{h.monthly.total}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Create `frontend/src/routes/habits.new.tsx`**

```tsx
import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/habits/new")({ component: () => (
  <ProtectedRoute><NewHabit /></ProtectedRoute>
) });

const schema = z.object({ name: z.string().min(1, "Name is required").max(255) });
type FormValues = z.infer<typeof schema>;

function NewHabit() {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const [type, setType] = useState<"build" | "break">("build");
  const form = useForm<FormValues>({ resolver: zodResolver(schema) });
  const create = trpc.habits.create.useMutation({
    onSuccess: () => {
      utils.habits.list.invalidate();
      navigate({ to: "/habits" });
    },
  });

  return (
    <div className="max-w-md space-y-6">
      <h1 className="text-xl font-semibold">New habit</h1>
      <Form {...form}>
        <form className="space-y-4" onSubmit={form.handleSubmit((data) => create.mutate({ ...data, type }))}>
          <FormField control={form.control} name="name" render={({ field }) => (
            <FormItem>
              <FormLabel>Habit name</FormLabel>
              <FormControl><Input placeholder="e.g. Meditate" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormItem>
            <FormLabel>Type</FormLabel>
            <div className="flex gap-2 mt-1">
              <Button type="button" variant={type === "build" ? "default" : "outline"} onClick={() => setType("build")}>Build</Button>
              <Button type="button" variant={type === "break" ? "default" : "outline"} onClick={() => setType("break")}>Break</Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Currently: <Badge variant={type === "build" ? "default" : "destructive"}>{type}</Badge>
            </p>
          </FormItem>
          {create.error && <p className="text-sm text-red-600">{create.error.message}</p>}
          <Button type="submit" disabled={create.isPending}>Create</Button>
        </form>
      </Form>
    </div>
  );
}
```

- [ ] **Step 3: Create `frontend/src/routes/habits.$habitId.edit.tsx`**

```tsx
import { createFileRoute, useNavigate, useParams } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

export const Route = createFileRoute("/habits/$habitId/edit")({ component: () => (
  <ProtectedRoute><EditHabit /></ProtectedRoute>
) });

const schema = z.object({ name: z.string().min(1, "Name is required").max(255) });
type FormValues = z.infer<typeof schema>;

function EditHabit() {
  const { habitId } = useParams({ from: "/habits/$habitId/edit" });
  const id = Number(habitId);
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const habit = trpc.habits.getById.useQuery({ id });
  const form = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (habit.data) form.reset({ name: habit.data.name });
  }, [habit.data]);

  const update = trpc.habits.update.useMutation({
    onSuccess: () => {
      utils.habits.getById.invalidate({ id });
      utils.habits.list.invalidate();
      navigate({ to: "/habits/$habitId", params: { habitId } });
    },
  });
  const archive = trpc.habits.archive.useMutation({
    onSuccess: () => {
      utils.habits.list.invalidate();
      navigate({ to: "/habits" });
    },
  });

  return (
    <div className="max-w-md space-y-6">
      <h1 className="text-xl font-semibold">Edit habit</h1>
      <Form {...form}>
        <form className="space-y-4" onSubmit={form.handleSubmit((data) => update.mutate({ id, ...data }))}>
          <FormField control={form.control} name="name" render={({ field }) => (
            <FormItem>
              <FormLabel>Habit name</FormLabel>
              <FormControl><Input {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          {update.error && <p className="text-sm text-red-600">{update.error.message}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={update.isPending}>Save</Button>
            <Button type="button" variant="destructive" onClick={() => archive.mutate({ id })}>Archive</Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
```

- [ ] **Step 4: Commit**

```bash
git add frontend/src/routes/habits.index.tsx frontend/src/routes/habits.new.tsx frontend/src/routes/habits.\$habitId.edit.tsx
git commit -m "feat(frontend): add habits list, create, and edit pages"
```

---

### Task 6.8: Habit detail with calendar + stats + goals

**Files:**
- Create: `frontend/src/routes/habits.$habitId.tsx`, `frontend/src/components/HabitCalendar.tsx`, `frontend/src/components/GoalProgress.tsx`

- [ ] **Step 1: Create `frontend/src/components/HabitCalendar.tsx`**

```tsx
import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Props {
  habitId: number;
  habitType: "build" | "break";
  logDates: string[];
}

function ymd(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function HabitCalendar({ habitId, habitType, logDates }: Props) {
  const utils = trpc.useUtils();
  const [month, setMonth] = useState(() => {
    const n = new Date();
    return { year: n.getUTCFullYear(), month: n.getUTCMonth() }; // month 0-11
  });
  const logged = new Set(logDates);
  const toggle = trpc.habitLogs.toggle.useMutation({
    onSuccess: () => utils.habits.getById.invalidate({ id: habitId }),
  });

  const first = new Date(Date.UTC(month.year, month.month, 1));
  const startDow = (first.getUTCDay() + 6) % 7; // Monday=0
  const daysInMonth = new Date(Date.UTC(month.year, month.month + 1, 0)).getUTCDate();
  const todayStr = ymd(new Date());
  const cells: (string | null)[] = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(ymd(new Date(Date.UTC(month.year, month.month, d))));

  const monthLabel = first.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const onColor = habitType === "build" ? "bg-green-600 text-white" : "bg-red-600 text-white";

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <Button variant="ghost" size="sm" onClick={() => setMonth((m) => prevMonth(m))}>←</Button>
        <span className="font-medium">{monthLabel}</span>
        <Button variant="ghost" size="sm" onClick={() => setMonth((m) => nextMonth(m))}>→</Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground mb-1">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => <div key={d}>{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((date, i) =>
          date === null ? (
            <div key={i} />
          ) : (
            <button
              key={date}
              disabled={date > todayStr || toggle.isPending}
              onClick={() => toggle.mutate({ habitId, date })}
              className={cn(
                "aspect-square rounded text-sm border border-border disabled:opacity-40",
                logged.has(date) ? onColor : "hover:bg-muted",
              )}
            >
              {Number(date.slice(8, 10))}
            </button>
          ),
        )}
      </div>
    </div>
  );
}

function prevMonth(m: { year: number; month: number }) {
  return m.month === 0 ? { year: m.year - 1, month: 11 } : { year: m.year, month: m.month - 1 };
}
function nextMonth(m: { year: number; month: number }) {
  return m.month === 11 ? { year: m.year + 1, month: 0 } : { year: m.year, month: m.month + 1 };
}
```

- [ ] **Step 2: Create `frontend/src/components/GoalProgress.tsx`**

```tsx
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface Props {
  title: string;
  current: number;
  target: number;
  achieved: boolean;
  targetDate: string;
}

export function GoalProgress({ title, current, target, achieved, targetDate }: Props) {
  const pct = Math.min(100, Math.round((current / target) * 100));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span>{title}</span>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">{current}/{target}</span>
          {achieved && <Badge variant="default" className="bg-green-600">Done ✓</Badge>}
        </div>
      </div>
      <Progress value={pct} className={cn(achieved && "[&>div]:bg-green-600")} />
      <p className="text-xs text-muted-foreground">by {targetDate}</p>
    </div>
  );
}
```

- [ ] **Step 3: Create `frontend/src/routes/habits.$habitId.tsx`**

```tsx
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { HabitCalendar } from "@/components/HabitCalendar";
import { GoalProgress } from "@/components/GoalProgress";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/habits/$habitId")({ component: () => (
  <ProtectedRoute><HabitDetail /></ProtectedRoute>
) });

function asDate(d: unknown): string {
  return typeof d === "string" ? d.slice(0, 10) : new Date(d as string).toISOString().slice(0, 10);
}

function HabitDetail() {
  const { habitId } = useParams({ from: "/habits/$habitId" });
  const id = Number(habitId);
  const habit = trpc.habits.getById.useQuery({ id });

  if (habit.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!habit.data) return <p>Not found.</p>;
  const h = habit.data;
  const streakLabel = h.type === "build" ? "day streak" : "days clean";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">{h.name}</h1>
          <p className="text-sm text-muted-foreground">{h.type} habit</p>
        </div>
        <Link to="/habits/$habitId/edit" params={{ habitId }}>
          <Button variant="outline" size="sm">Edit</Button>
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label={streakLabel} value={h.streak} />
        <Stat label="This week" value={`${h.weekly.completed}/7`} sub={`${h.weekly.missed} missed`} />
        <Stat label="This month" value={`${h.monthly.completed}/${h.monthly.total}`} sub={`${h.monthly.missed} missed`} />
      </div>

      <Card>
        <CardHeader><CardTitle>Calendar</CardTitle></CardHeader>
        <CardContent>
          <HabitCalendar habitId={id} habitType={h.type} logDates={h.logDates.map(asDate)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Goals</CardTitle>
          <Link to="/goals/new" search={{ habitId: id }}><Button size="sm" variant="outline">Add goal</Button></Link>
        </CardHeader>
        <CardContent className="space-y-4">
          {h.goals.length === 0 && <p className="text-sm text-muted-foreground">No goals yet.</p>}
          {h.goals.map((g) => (
            <GoalProgress
              key={g.id}
              title={g.title}
              current={g.progress.current}
              target={g.progress.target}
              achieved={g.progress.achieved}
              targetDate={asDate(g.targetDate)}
            />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <Card>
      <CardContent className="text-center">
        <div className="text-2xl font-bold">{value}</div>
        <div className="text-xs text-muted-foreground">{label}</div>
        {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 4: Typecheck**

Run: `pnpm --filter frontend exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/routes/habits.\$habitId.tsx frontend/src/components/HabitCalendar.tsx frontend/src/components/GoalProgress.tsx
git commit -m "feat(frontend): add habit detail with calendar, stats, and goal progress"
```

---

### Task 6.9: Goals list + create + edit pages

**Files:**
- Create: `frontend/src/routes/goals.index.tsx`, `frontend/src/routes/goals.new.tsx`, `frontend/src/routes/goals.$goalId.edit.tsx`

- [ ] **Step 1: Create `frontend/src/routes/goals.index.tsx`**

```tsx
import { createFileRoute, Link } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const Route = createFileRoute("/goals/")({ component: () => (
  <ProtectedRoute><GoalsList /></ProtectedRoute>
) });

function asDate(d: unknown): string {
  return typeof d === "string" ? d.slice(0, 10) : new Date(d as string).toISOString().slice(0, 10);
}

function GoalsList() {
  const goals = trpc.goals.list.useQuery();
  const habits = trpc.habits.list.useQuery();
  const habitName = (id: number) => habits.data?.find((h) => h.id === id)?.name ?? `Habit #${id}`;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Goals</h1>
        <Link to="/goals/new"><Button size="sm">New goal</Button></Link>
      </div>
      {goals.data?.length === 0 && <p className="text-muted-foreground">No goals yet.</p>}
      {goals.data?.map((g) => (
        <Card key={g.id}>
          <CardContent className="flex items-center justify-between">
            <div>
              <div className="font-medium">{g.title}</div>
              <div className="text-sm text-muted-foreground">
                {habitName(g.habitId)} · {g.targetType} {g.targetValue} · by {asDate(g.targetDate)}
              </div>
            </div>
            <Link to="/goals/$goalId/edit" params={{ goalId: String(g.id) }}>
              <Button variant="outline" size="sm">Edit</Button>
            </Link>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Create `frontend/src/routes/goals.new.tsx`** (reads optional `?habitId=` search param)

```tsx
import { useState } from "react";
import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/goals/new")({
  validateSearch: (s: Record<string, unknown>): { habitId?: number } => ({
    habitId: s.habitId != null ? Number(s.habitId) : undefined,
  }),
  component: () => <ProtectedRoute><NewGoal /></ProtectedRoute>,
});

const schema = z.discriminatedUnion("targetType", [
  z.object({
    title: z.string().min(1, "Title is required").max(255),
    targetType: z.literal("streak"),
    targetValue: z.coerce.number().int().positive("Must be a positive integer"),
    targetDate: z.string().min(1, "Target date is required"),
    periodStart: z.string().optional(),
  }),
  z.object({
    title: z.string().min(1, "Title is required").max(255),
    targetType: z.literal("count"),
    targetValue: z.coerce.number().int().positive("Must be a positive integer"),
    targetDate: z.string().min(1, "Target date is required"),
    periodStart: z.string().min(1, "Period start is required for count goals"),
  }),
]);
type FormValues = z.infer<typeof schema>;

function NewGoal() {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const search = useSearch({ from: "/goals/new" });
  const habits = trpc.habits.list.useQuery();
  const [habitId, setHabitId] = useState<number | undefined>(search.habitId);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { targetType: "streak", targetValue: 10 },
  });
  const targetType = form.watch("targetType");

  const create = trpc.goals.create.useMutation({
    onSuccess: () => {
      utils.goals.list.invalidate();
      if (habitId) utils.habits.getById.invalidate({ id: habitId });
      navigate({ to: "/goals" });
    },
  });

  return (
    <div className="max-w-md space-y-6">
      <h1 className="text-xl font-semibold">New goal</h1>
      <Form {...form}>
        <form
          className="space-y-4"
          onSubmit={form.handleSubmit((data) => {
            if (!habitId) return;
            create.mutate({
              habitId,
              ...data,
              periodStart: data.targetType === "count" ? data.periodStart : null,
            });
          })}
        >
          {/* Habit picker — shadcn Select */}
          <FormItem>
            <FormLabel>Habit</FormLabel>
            <Select
              value={habitId ? String(habitId) : ""}
              onValueChange={(v) => setHabitId(Number(v))}
            >
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder="Select a habit" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {habits.data?.map((h) => (
                  <SelectItem key={h.id} value={String(h.id)}>{h.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!habitId && <p className="text-xs text-muted-foreground mt-1">Required</p>}
          </FormItem>

          <FormField control={form.control} name="title" render={({ field }) => (
            <FormItem>
              <FormLabel>Title</FormLabel>
              <FormControl><Input placeholder="e.g. 30-day streak" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />

          <FormField control={form.control} name="targetType" render={({ field }) => (
            <FormItem>
              <FormLabel>Type</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="streak">Streak</SelectItem>
                  <SelectItem value="count">Count</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )} />

          <FormField control={form.control} name="targetValue" render={({ field }) => (
            <FormItem>
              <FormLabel>Target value</FormLabel>
              <FormControl><Input type="number" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />

          {targetType === "count" && (
            <FormField control={form.control} name="periodStart" render={({ field }) => (
              <FormItem>
                <FormLabel>Period start</FormLabel>
                <FormControl><Input type="date" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
          )}

          <FormField control={form.control} name="targetDate" render={({ field }) => (
            <FormItem>
              <FormLabel>Target date</FormLabel>
              <FormControl><Input type="date" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />

          {create.error && <p className="text-sm text-red-600">{create.error.message}</p>}
          <Button type="submit" disabled={create.isPending || !habitId}>Create goal</Button>
        </form>
      </Form>
    </div>
  );
}
```

- [ ] **Step 3: Create `frontend/src/routes/goals.$goalId.edit.tsx`**

```tsx
import { createFileRoute, useNavigate, useParams } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

export const Route = createFileRoute("/goals/$goalId/edit")({ component: () => (
  <ProtectedRoute><EditGoal /></ProtectedRoute>
) });

const schema = z.object({
  title: z.string().min(1, "Title is required").max(255),
  targetValue: z.coerce.number().int().positive("Must be a positive integer"),
  targetDate: z.string().min(1, "Target date is required"),
});
type FormValues = z.infer<typeof schema>;

function asDate(d: unknown): string {
  return typeof d === "string" ? d.slice(0, 10) : new Date(d as string).toISOString().slice(0, 10);
}

function EditGoal() {
  const { goalId } = useParams({ from: "/goals/$goalId/edit" });
  const id = Number(goalId);
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const goals = trpc.goals.list.useQuery();
  const goal = goals.data?.find((g) => g.id === id);
  const form = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (goal) form.reset({ title: goal.title, targetValue: goal.targetValue, targetDate: asDate(goal.targetDate) });
  }, [goal]);

  const update = trpc.goals.update.useMutation({
    onSuccess: () => {
      utils.goals.list.invalidate();
      navigate({ to: "/goals" });
    },
  });
  const del = trpc.goals.delete.useMutation({
    onSuccess: () => {
      utils.goals.list.invalidate();
      navigate({ to: "/goals" });
    },
  });

  if (!goal) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <div className="max-w-md space-y-6">
      <h1 className="text-xl font-semibold">Edit goal</h1>
      <Form {...form}>
        <form className="space-y-4" onSubmit={form.handleSubmit((data) => update.mutate({ id, ...data }))}>
          <FormField control={form.control} name="title" render={({ field }) => (
            <FormItem>
              <FormLabel>Title</FormLabel>
              <FormControl><Input {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="targetValue" render={({ field }) => (
            <FormItem>
              <FormLabel>Target value</FormLabel>
              <FormControl><Input type="number" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="targetDate" render={({ field }) => (
            <FormItem>
              <FormLabel>Target date</FormLabel>
              <FormControl><Input type="date" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          {update.error && <p className="text-sm text-red-600">{update.error.message}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={update.isPending}>Save</Button>
            <Button type="button" variant="destructive" onClick={() => del.mutate({ id })}>Delete</Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
```

- [ ] **Step 4: Typecheck**

Run: `pnpm --filter frontend exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/routes/goals.index.tsx frontend/src/routes/goals.new.tsx frontend/src/routes/goals.\$goalId.edit.tsx
git commit -m "feat(frontend): add goals list, create, and edit pages"
```

---

## Phase 7 — Containerization

### Task 7.1: Backend Dockerfile + entrypoint

**Files:**
- Create: `backend/Dockerfile`, `backend/docker-entrypoint.sh`

- [ ] **Step 1: Create `backend/docker-entrypoint.sh`**

```bash
#!/bin/sh
set -e

echo "[entrypoint] running migrations…"
node dist/db/migrate.js

if [ "$SEED_ON_BOOT" = "true" ]; then
  echo "[entrypoint] seeding…"
  node dist/db/seed.js
fi

echo "[entrypoint] starting server…"
exec node dist/index.js
```

- [ ] **Step 2: Create `backend/Dockerfile`**

```dockerfile
FROM node:22-alpine AS build
RUN npm install -g pnpm@10.11.0
WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY backend/package.json ./backend/
RUN pnpm install --filter backend --frozen-lockfile
COPY backend ./backend
RUN pnpm --filter backend build

FROM node:22-alpine AS runtime
RUN npm install -g pnpm@10.11.0
WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY backend/package.json ./backend/
RUN pnpm install --filter backend --prod --frozen-lockfile
COPY --from=build /app/backend/dist ./backend/dist
COPY --from=build /app/backend/drizzle ./backend/drizzle
COPY backend/docker-entrypoint.sh ./backend/docker-entrypoint.sh
RUN chmod +x ./backend/docker-entrypoint.sh
WORKDIR /app/backend
EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
```

> Note: `migrate.js` uses `migrationsFolder: "./drizzle"` and the entrypoint runs from `/app/backend`, so the path resolves.

- [ ] **Step 3: Commit**

```bash
git add backend/Dockerfile backend/docker-entrypoint.sh
git commit -m "build(backend): add Dockerfile and migrate/seed entrypoint"
```

---

### Task 7.2: Frontend Dockerfile + nginx

**Files:**
- Create: `frontend/Dockerfile`, `frontend/nginx.conf`

The frontend needs the backend's TS source available at build time (type-only import). We copy both packages into the build stage.

- [ ] **Step 1: Create `frontend/nginx.conf`**

```nginx
server {
  listen 80;
  server_name _;
  root /usr/share/nginx/html;
  index index.html;

  location / {
    try_files $uri $uri/ /index.html;
  }
}
```

- [ ] **Step 2: Create `frontend/Dockerfile`**

```dockerfile
FROM node:22-alpine AS build
RUN npm install -g pnpm@10.11.0
WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY frontend/package.json ./frontend/
COPY backend/package.json ./backend/
RUN pnpm install --filter frontend --frozen-lockfile
COPY frontend ./frontend
COPY backend/src ./backend/src
COPY backend/tsconfig.json ./backend/tsconfig.json
ARG VITE_API_URL=http://localhost:3000
ENV VITE_API_URL=$VITE_API_URL
RUN pnpm --filter frontend build

FROM nginx:alpine AS runtime
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
```

- [ ] **Step 3: Commit**

```bash
git add frontend/Dockerfile frontend/nginx.conf
git commit -m "build(frontend): add Dockerfile (nginx static serve) and config"
```

---

### Task 7.3: compose.yml

**Files:**
- Create: `compose.yml`

- [ ] **Step 1: Create `compose.yml`**

```yaml
services:
  db:
    image: mysql:8
    restart: unless-stopped
    environment:
      MYSQL_ROOT_PASSWORD: ${MYSQL_ROOT_PASSWORD}
      MYSQL_DATABASE: ${DB_NAME}
      MYSQL_USER: ${DB_USER}
      MYSQL_PASSWORD: ${DB_PASSWORD}
    ports:
      - "3306:3306"
    volumes:
      - db_data:/var/lib/mysql
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "localhost", "-u", "root", "-p${MYSQL_ROOT_PASSWORD}"]
      interval: 5s
      timeout: 5s
      retries: 20

  backend:
    build:
      context: .
      dockerfile: backend/Dockerfile
    restart: unless-stopped
    depends_on:
      db:
        condition: service_healthy
    environment:
      DB_HOST: db
      DB_PORT: 3306
      DB_NAME: ${DB_NAME}
      DB_USER: ${DB_USER}
      DB_PASSWORD: ${DB_PASSWORD}
      JWT_SECRET: ${JWT_SECRET}
      SESSION_TTL_DAYS: ${SESSION_TTL_DAYS}
      CORS_ORIGIN: ${CORS_ORIGIN}
      BACKEND_PORT: 3000
      SEED_ON_BOOT: ${SEED_ON_BOOT}
    ports:
      - "3000:3000"

  frontend:
    build:
      context: .
      dockerfile: frontend/Dockerfile
      args:
        VITE_API_URL: http://localhost:3000
    restart: unless-stopped
    depends_on:
      - backend
    ports:
      - "5173:80"

volumes:
  db_data:
```

- [ ] **Step 2: Create `.env` from example and bring the stack up**

Run:
```bash
cp .env.example .env
docker compose up --build
```
Expected: `db` becomes healthy, `backend` runs migrations + seed and logs `listening on :3000`, `frontend` serves on `:5173`.

- [ ] **Step 3: Smoke-test end to end**

In a browser open `http://localhost:5173`, log in with `demo@example.com` / `password123`. Verify: dashboard lists seeded habits with streaks; opening a habit shows the calendar with marked days; toggling a day updates immediately; goals show progress bars.

Run the gated integration tests against the live DB:
```bash
TEST_DB_URL=1 DB_HOST=127.0.0.1 DB_PORT=3306 DB_NAME=habitshaper DB_USER=habitshaper DB_PASSWORD=changeme JWT_SECRET=test CORS_ORIGIN=http://localhost:5173 pnpm --filter backend test
```
Expected: integration block runs and passes.

- [ ] **Step 4: Commit**

```bash
git add compose.yml
git commit -m "build: add compose.yml orchestrating db, backend, frontend"
```

---

## Phase 8 — Documentation

### Task 8.1: README

**Files:**
- Create: `README.md`

- [ ] **Step 1: Create `README.md`**

````markdown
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
```
email:    demo@example.com
password: password123
```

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
- **Break habits** — log relapses; track clean streaks that reset on relapse.
- **Calendar** — toggle any past day (not the future) to backfill history.
- **Goals** — structured `streak` or `count` targets with a deadline; progress auto-computed.
- **Auth** — email/password, JWT stored in an httpOnly cookie with a sliding session.

## Development (without Docker)

```bash
pnpm install
# start MySQL however you like, then:
pnpm --filter backend db:migrate
pnpm --filter backend db:seed
pnpm dev:backend     # :3000
pnpm dev:frontend    # :5173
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
````

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs: add README with run instructions and env reference"
```

---

## Final Verification Checklist

After all tasks, confirm against the spec:

- [ ] `docker compose up --build` from a clean checkout brings up all three services with no manual steps.
- [ ] Migrations + seed run automatically; demo user can log in.
- [ ] Build habit: mark today complete → streak increments; uncheck → decrements.
- [ ] Break habit: clean streak counts relapse-free days; logging a relapse resets it.
- [ ] Calendar allows toggling past days; future days disabled.
- [ ] Weekly + monthly completion rates display with correct missed counts.
- [ ] Goals: create both `streak` and `count` goals; progress bars compute correctly for build and break habits.
- [ ] Goals editable and deletable; habits editable and archivable (soft delete).
- [ ] Logging out clears the session; protected pages redirect to `/login`.
- [ ] `pnpm --filter backend test` passes (unit + gated integration when DB present).
- [ ] `.env.example` present; `.env`, `node_modules`, build artifacts gitignored.
