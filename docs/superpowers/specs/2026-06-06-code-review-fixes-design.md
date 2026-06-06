# Code Review Fixes Design

No new features. Addresses 8 confirmed bugs and 3 code-quality improvements found during
a post-implementation code review. All changes are confined to existing files except one
new migration and one new shared frontend module.

---

## Bug Fixes

### 1. Future-date guard on `habitLogs.toggle`

**Problem:** The `date` field is only validated for format (`/^\d{4}-\d{2}-\d{2}$/`). A
client can send `2099-12-31` and the log row is inserted, instantly inflating streaks and
weekly/monthly rates without the user completing anything.

**Fix:** After the ownership check, reject if `input.date > today` with `BAD_REQUEST`.
`today` is `new Date().toISOString().slice(0, 10)` (UTC, server-side — consistent with
how all other server-side date logic works).

File: `backend/src/routers/habitLogs.ts`

---

### 2. Build+count goal falsely marked failed on deadline day

**Problem:** `goalProgress` in `stats.ts` line 130 reads:

```ts
if (today >= goal.targetDate)
  return { ..., status: "failed" };
```

`goalCompute.ts` only sets `effectiveToday = targetDate` when `today > targetDate`
(strict). On the exact deadline day `today === targetDate`, so `effectiveToday === today ===
targetDate`. The `>=` check fires immediately, marking the goal failed before the user has
had a chance to log that day.

**Fix:** Change `>=` to `>`:

```ts
if (today > goal.targetDate)
  return { ..., status: "failed" };
```

The downstream finalisation guard in `goalCompute.ts` (`finalized && status === "on_track"
→ "failed"`) already handles the post-deadline case correctly. The existing test
`build+count: failed when deadline passed` passes because `goalCompute` passes
`effectiveToday = td` (past the deadline) in that scenario — the stats function receives a
`today` that is strictly past `targetDate`, so the `>` check still fires.

File: `backend/src/lib/stats.ts`

---

### 3. HabitCalendar initialises month state from UTC

**Problem:** `useState` in `useHabitCalendar` seeds the displayed month with:

```ts
const n = new Date();
return { year: n.getUTCFullYear(), month: n.getUTCMonth() };
```

But `todayStr` (and the `disabled` predicate on each cell) is computed via `localToday()`,
which uses `Intl.DateTimeFormat("en-CA")`. For users east of UTC near midnight (e.g.
UTC+10 at 23:05 on Dec 31), `getUTCMonth()` returns 11 (December) while `localToday()`
returns January 1. The calendar renders December, but the "today" cell is January 1 — a
day that does not exist in the rendered month.

**Fix:** Derive the initial `{ year, month }` from `localToday()`:

```ts
const [month, setMonth] = useState(() => {
  const parts = localToday().split("-").map(Number); // [YYYY, MM, DD]
  return { year: parts[0], month: parts[1] - 1 };   // month is 0-indexed for Date
});
```

File: `frontend/src/components/HabitCalendar.tsx`

---

### 4. Active goals filter hides recently achieved goals on habit detail page

**Problem:** `activeGoals` in `habits.$habitId.tsx` drops any goal with
`targetDate < today`, unconditionally:

```ts
const td = asDate(g.targetDate);
if (td < today) return false;
```

Goals achieved just before their deadline disappear the moment that deadline passes,
giving no visible confirmation of success.

**Fix:** Keep goals whose `targetDate` is within the past 7 days so recent achievements
stay visible for a short buffer. Goals older than 7 days past their deadline are dropped,
keeping the list uncluttered.

```ts
const sevenDaysAgo = addDays(today, -7); // reuse the addDays helper from stats.ts (frontend copy)

if (g.achievedAt) {
  // show achieved goals for 7 days past their deadline, then drop
  return asDate(g.targetDate) >= sevenDaysAgo;
}
const td = asDate(g.targetDate);
if (td < today) return false;
if (g.targetType === "count" && g.periodStart && asDate(g.periodStart) > today) return false;
return true;
```

`addDays` is a pure UTC string helper already in `backend/src/lib/stats.ts`. A copy
lives (or will live) in `frontend/src/lib/utils.ts` as a small exported helper.

File: `frontend/src/routes/habits.$habitId.tsx`

---

### 5. Missing explicit DB index on `habits.userId`

**Problem:** All habit queries (`listTracked`, `list`, `getById`, `archive`, `untrack`,
`retrack`) filter by `userId`. The schema only declares a foreign key reference to
`users.id`, which does not create an index on `habits.user_id` in MySQL. Every request
does a full table scan across all users' habits.

**Fix:** Add an explicit Drizzle index to the `habits` table definition, then generate and
commit the migration.

```ts
export const habits = mysqlTable(
  "habits",
  { /* columns unchanged */ },
  (t) => ({
    idxUserId: index("idx_habits_user_id").on(t.userId),
  }),
);
```

The migration is a single `CREATE INDEX` statement. It will be picked up and applied
automatically by `runMigrations()` on next boot (Docker or manual).

Files: `backend/src/db/schema.ts`, `backend/drizzle/0002_indexes.sql`,
`backend/drizzle/meta/_journal.json`

---

### 6. N+1 queries in `listTracked` and `habits.list`

**Problem:** Both handlers call `loadLogDates(db, h.id)` inside a `Promise.all` — one
`SELECT` per habit row. With N habits on the dashboard this is N+1 round-trips; at the
`pageSize` cap of 500 it is 502.

**Fix:** Replace `loadLogDates` with a `batchLoadLogDates` function that issues one
`SELECT … WHERE habitId IN (…)` and groups results in memory:

```ts
async function batchLoadLogDates(db: DB, habitIds: number[]): Promise<Map<number, string[]>> {
  if (habitIds.length === 0) return new Map();
  const rows = await db
    .select({ habitId: habitLogs.habitId, d: habitLogs.loggedDate })
    .from(habitLogs)
    .where(inArray(habitLogs.habitId, habitIds));
  const map = new Map<number, string[]>(habitIds.map((id) => [id, []]));
  for (const row of rows) {
    const dateStr = typeof row.d === "string"
      ? row.d
      : new Date(row.d as Date).toISOString().slice(0, 10);
    map.get(row.habitId)!.push(dateStr);
  }
  return map;
}
```

Both `listTracked` and `list` call this once before the `Promise.all`, then look up each
habit's log dates from the map. `inArray` is imported from `drizzle-orm`.

`loadLogDates` is still used by `getById` (single habit) — it stays.

File: `backend/src/routers/habits.ts`

---

### 7. No maximum password length

**Problem:** `credentials` schema enforces `z.string().min(8)` with no upper bound. bcrypt
truncates input at 72 bytes but the full payload is allocated before that — an attacker
can send megabyte-sized strings as a cheap memory-pressure vector.

**Fix:** Add `.max(128)`:

```ts
const credentials = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
});
```

File: `backend/src/routers/auth.ts`

---


## Code Quality Improvements

### A. Extract `asDate()` to `frontend/src/lib/utils.ts`

The same one-liner is defined independently in three files:

| File | Line |
|---|---|
| `frontend/src/routes/habits.$habitId.tsx` | 17 |
| `frontend/src/routes/goals.index.tsx` | 16 |
| `frontend/src/routes/goals.$goalId.edit.tsx` | 32 |

```ts
function asDate(d: unknown): string {
  return typeof d === "string" ? d.slice(0, 10) : new Date(d as string).toISOString().slice(0, 10);
}
```

Add it as a named export to `frontend/src/lib/utils.ts` (which already exports `cn`).
Remove the local definitions and import from `@/lib/utils` in all three files.

---

### B. Consolidate goal form schema

`goals.new.tsx` defines a discriminated `z.union` (streak branch vs count branch, with
`periodStart` required for count). `goals.$goalId.edit.tsx` defines a flat `z.object`
with a `.refine()`. They validate different things for the same underlying data shape. A
change to `periodStart` rules would need to be applied in both.

Extract into `frontend/src/lib/goalSchema.ts`:

```ts
export const newGoalSchema = z.union([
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
  }).refine(
    (data) => data.periodStart <= data.targetDate,
    { message: "Period start must be on or before target date", path: ["periodStart"] },
  ),
]);

export const editGoalSchema = z.object({
  title: z.string().min(1, "Title is required").max(255),
  targetValue: z.coerce.number().int().positive("Must be a positive integer"),
  targetDate: z.string().min(1, "Target date is required"),
  periodStart: z.string().optional(),
}).refine(
  (data) => !data.periodStart || data.periodStart <= data.targetDate,
  { message: "Period start must be on or before target date", path: ["periodStart"] },
);

export type NewGoalFormValues = z.infer<typeof newGoalSchema>;
export type EditGoalFormValues = z.infer<typeof editGoalSchema>;
```

Both route files replace their local `schema` / `FormValues` with the imported ones.

---

### C. Standardise habit query for `HabitCombobox`

`goals.new.tsx:49` uses `trpc.habits.listTracked.useQuery({})` to populate the
HabitCombobox. This fetches stats fields (streak, weekly, monthly) that are never used in
the combobox, and defaults `today` to the server's UTC time instead of the client's local
time.

`goals.index.tsx` already uses `trpc.habits.list.useQuery({ today, pageSize: 200, sortBy:
"name", sortDir: "asc" })` for the same combobox.

**Fix:** Replace the `listTracked` call in `goals.new.tsx` with the same `habits.list`
query pattern, and update the `habits.data ?? []` accessor to `habits.data?.items ?? []`
to match the paginated response shape.

File: `frontend/src/routes/goals.new.tsx`
