# Code Review Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix 7 confirmed bugs and apply 3 code-quality improvements identified in the post-implementation code review.

**Architecture:** Backend fixes land first (isolated, testable); shared frontend utilities next; component fixes last. No schema changes to existing columns — only a new index migration. All existing tests must remain green after each task.

**Tech Stack:** tRPC v11 · Drizzle ORM (MySQL2) · React 19 · TanStack Router · Vitest (backend unit + integration tests)

---

### Task 1: Backend — fix count goal falsely failed on deadline day

**Spec:** [2026-06-06-code-review-fixes-design.md § Bug 2](../specs/2026-06-06-code-review-fixes-design.md)

**Files:**
- Modify: `backend/src/lib/stats.ts:130`
- Modify: `backend/src/__tests__/stats.test.ts`

- [ ] **Step 1: Write the failing test**

Add inside the `"goalProgress – status"` describe block in `backend/src/__tests__/stats.test.ts`:

```ts
it("build+count: on_track on exact deadline day when one more log can still achieve it", () => {
  // current=4, target=5, today===targetDate → 1 day available, need 1 more → on_track
  const r = goalProgress(
    { targetType: "count", targetValue: 5, periodStart: "2026-06-01", targetDate: "2026-06-05" },
    "build",
    ["2026-06-01", "2026-06-02", "2026-06-03", "2026-06-04"],
    "2026-06-05",
  );
  expect(r.status).toBe("on_track");
});
```

- [ ] **Step 2: Run test to confirm it fails**

```bash
pnpm --filter backend test
```

Expected: FAIL — `expect(received).toBe(expected)` — received `"failed"`, expected `"on_track"`.

- [ ] **Step 3: Fix the condition in `stats.ts`**

In `backend/src/lib/stats.ts`, line 130, change:

```ts
  if (today >= goal.targetDate)
```

to:

```ts
  if (today > goal.targetDate)
```

- [ ] **Step 4: Run tests to confirm passing**

```bash
pnpm --filter backend test
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add backend/src/lib/stats.ts backend/src/__tests__/stats.test.ts
git commit -m "fix(stats): count goal on_track on deadline day — change >= to >"
```

---

### Task 2: Backend — future-date guard on `habitLogs.toggle`

**Spec:** [2026-06-06-code-review-fixes-design.md § Bug 1](../specs/2026-06-06-code-review-fixes-design.md)

**Files:**
- Modify: `backend/src/routers/habitLogs.ts`
- Modify: `backend/src/__tests__/routers.test.ts`

- [ ] **Step 1: Write the failing integration test**

Add inside the `maybe("router integration", () => {` block in `backend/src/__tests__/routers.test.ts`, after the existing habit toggle test:

```ts
it("rejects toggling a future date", async () => {
  const { caller: c } = caller(cookie);
  const habit = await c.habits.create({ name: "FutureDateTest", type: "build" });
  await expect(
    c.habitLogs.toggle({ habitId: habit.id, date: "2099-12-31" })
  ).rejects.toThrow();
});
```

- [ ] **Step 2: Run test to confirm it fails (integration only — skip without DB)**

```bash
pnpm --filter backend test
```

Expected: test skipped when `TEST_DB_URL` is unset. With a DB, expected FAIL.

- [ ] **Step 3: Add the future-date guard in `habitLogs.ts`**

Replace the current mutation body with:

```ts
export const habitLogsRouter = router({
  toggle: protectedProcedure
    .input(z.object({ habitId: z.number(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
    .mutation(async ({ ctx, input }) => {
      const today = new Date().toISOString().slice(0, 10);
      if (input.date > today)
        throw new TRPCError({ code: "BAD_REQUEST", message: "Cannot log a future date" });
      const [habit] = await ctx.db.select({ id: habits.id }).from(habits).where(and(eq(habits.id, input.habitId), eq(habits.userId, ctx.userId)));
      if (!habit) throw new TRPCError({ code: "NOT_FOUND" });
      const dateObj = new Date(input.date + "T00:00:00Z");
      const existing = await ctx.db.select({ id: habitLogs.id }).from(habitLogs).where(and(eq(habitLogs.habitId, input.habitId), eq(habitLogs.loggedDate, dateObj)));
      if (existing.length > 0) {
        await ctx.db.delete(habitLogs).where(eq(habitLogs.id, existing[0].id));
        return { logged: false };
      }
      await ctx.db.insert(habitLogs).values({ habitId: input.habitId, loggedDate: dateObj });
      return { logged: true };
    }),
});
```

- [ ] **Step 4: Run tests**

```bash
pnpm --filter backend test
```

Expected: all unit tests pass; integration test passes with DB, skipped without.

- [ ] **Step 5: Commit**

```bash
git add backend/src/routers/habitLogs.ts backend/src/__tests__/routers.test.ts
git commit -m "fix(habitLogs): reject toggle for future dates"
```

---

### Task 3: Backend — password max length

**Spec:** [2026-06-06-code-review-fixes-design.md § Bug 7](../specs/2026-06-06-code-review-fixes-design.md)

**Files:**
- Modify: `backend/src/routers/auth.ts:9`

- [ ] **Step 1: Add `.max(128)` to the password field**

In `backend/src/routers/auth.ts`, change line 9:

```ts
const credentials = z.object({ email: z.string().email(), password: z.string().min(8) });
```

to:

```ts
const credentials = z.object({ email: z.string().email(), password: z.string().min(8).max(128) });
```

- [ ] **Step 2: Run tests**

```bash
pnpm --filter backend test
```

Expected: all tests pass.

- [ ] **Step 3: Commit**

```bash
git add backend/src/routers/auth.ts
git commit -m "fix(auth): cap password length at 128 characters"
```

---

### Task 4: Backend — DB index on `habits.userId`

**Spec:** [2026-06-06-code-review-fixes-design.md § Bug 5](../specs/2026-06-06-code-review-fixes-design.md)

**Files:**
- Modify: `backend/src/db/schema.ts`
- Create: `backend/drizzle/0002_indexes.sql`
- Modify: `backend/drizzle/meta/_journal.json`

- [ ] **Step 1: Add the index to the schema**

In `backend/src/db/schema.ts`, update the import line to include `index`:

```ts
import {
  mysqlTable,
  int,
  varchar,
  mysqlEnum,
  date,
  timestamp,
  unique,
  index,
} from "drizzle-orm/mysql-core";
```

Then add a table-level callback to `habits`:

```ts
export const habits = mysqlTable(
  "habits",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    type: mysqlEnum("type", ["build", "break"]).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
    archivedAt: timestamp("archived_at"),
    untrackedAt: timestamp("untracked_at"),
  },
  (t) => ({
    idxUserId: index("idx_habits_user_id").on(t.userId),
  }),
);
```

- [ ] **Step 2: Create the migration SQL file**

Create `backend/drizzle/0002_indexes.sql` with:

```sql
CREATE INDEX `idx_habits_user_id` ON `habits` (`user_id`);
```

- [ ] **Step 3: Register the migration in the journal**

In `backend/drizzle/meta/_journal.json`, add the new entry to the `entries` array:

```json
{
  "version": "7",
  "dialect": "mysql",
  "entries": [
    {
      "idx": 0,
      "version": "5",
      "when": 1780600075985,
      "tag": "0000_violet_union_jack",
      "breakpoints": true
    },
    {
      "idx": 1,
      "version": "5",
      "when": 1780600076000,
      "tag": "0001_untrack",
      "breakpoints": true
    },
    {
      "idx": 2,
      "version": "5",
      "when": 1780736400000,
      "tag": "0002_indexes",
      "breakpoints": true
    }
  ]
}
```

- [ ] **Step 4: Run backend tests (TypeScript check)**

```bash
pnpm --filter backend test
```

Expected: all tests pass (the migration is applied at runtime, not test time).

- [ ] **Step 5: Commit**

```bash
git add backend/src/db/schema.ts backend/drizzle/0002_indexes.sql backend/drizzle/meta/_journal.json
git commit -m "feat(db): add index on habits.user_id"
```

---

### Task 5: Backend — batch log-date fetch (fix N+1)

**Spec:** [2026-06-06-code-review-fixes-design.md § Bug 6](../specs/2026-06-06-code-review-fixes-design.md)

**Files:**
- Modify: `backend/src/routers/habits.ts`

- [ ] **Step 1: Add `inArray` to the drizzle-orm import**

In `backend/src/routers/habits.ts`, change the first import line from:

```ts
import { and, eq, isNull, like, asc, desc, sql } from "drizzle-orm";
```

to:

```ts
import { and, eq, isNull, inArray, like, asc, desc, sql } from "drizzle-orm";
```

- [ ] **Step 2: Add `batchLoadLogDates` helper after `loadLogDates`**

Insert this function after the existing `loadLogDates` function (around line 19):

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

- [ ] **Step 3: Update `listTracked` to use the batch helper**

Replace the `listTracked` query body (the `Promise.all` and return) with:

```ts
listTracked: protectedProcedure
  .input(z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }))
  .query(async ({ ctx, input }) => {
    const t = input.today ?? today();
    const rows = await ctx.db.select().from(habits).where(
      and(eq(habits.userId, ctx.userId), isNull(habits.archivedAt), isNull(habits.untrackedAt))
    );
    const logsByHabit = await batchLoadLogDates(ctx.db, rows.map((h) => h.id));
    return rows.map((h: Habit) => {
      const logs = logsByHabit.get(h.id) ?? [];
      return { ...h, streak: computeStreak(h.type, logs, t), weekly: weeklyRate(logs, t), monthly: monthlyRate(logs, t), loggedToday: logs.includes(t) };
    });
  }),
```

- [ ] **Step 4: Update `list` to use the batch helper**

Replace the tail of the `list` query handler (from `const t = input.today;` onward) with:

```ts
      const t = input.today;
      const logsByHabit = await batchLoadLogDates(ctx.db, rows.map((h) => h.id));
      const items = rows.map((h: Habit) => {
        const logs = logsByHabit.get(h.id) ?? [];
        return { ...h, streak: computeStreak(h.type, logs, t), weekly: weeklyRate(logs, t), monthly: monthlyRate(logs, t), loggedToday: logs.includes(t) };
      });

      return { items, total: Number(total) };
    }),
```

- [ ] **Step 5: Run tests**

```bash
pnpm --filter backend test
```

Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add backend/src/routers/habits.ts
git commit -m "perf(habits): batch log-date fetch — replace N+1 with single IN query"
```

---

### Task 6: Frontend — add `asDate` and `addDays` to `utils.ts`

**Spec:** [2026-06-06-code-review-fixes-design.md § Improvement A](../specs/2026-06-06-code-review-fixes-design.md)

**Files:**
- Modify: `frontend/src/lib/utils.ts`
- Modify: `frontend/src/routes/habits.$habitId.tsx`
- Modify: `frontend/src/routes/goals.index.tsx`
- Modify: `frontend/src/routes/goals.$goalId.edit.tsx`

- [ ] **Step 1: Add `asDate` and `addDays` exports to `utils.ts`**

Replace the entire contents of `frontend/src/lib/utils.ts` with:

```ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Normalise a DB date value (string or Date) to YYYY-MM-DD. */
export function asDate(d: unknown): string {
  return typeof d === "string" ? d.slice(0, 10) : new Date(d as string).toISOString().slice(0, 10);
}

/** Add `days` to a YYYY-MM-DD string (UTC), returning YYYY-MM-DD. */
export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
```

- [ ] **Step 2: Update `habits.$habitId.tsx`**

Remove the local `asDate` definition (lines 17–19):

```ts
function asDate(d: unknown): string {
  return typeof d === "string" ? d.slice(0, 10) : new Date(d as string).toISOString().slice(0, 10);
}
```

Add to the imports at the top of the file:

```ts
import { asDate, addDays } from "@/lib/utils";
```

- [ ] **Step 3: Update `goals.index.tsx`**

Remove the local `asDate` definition (lines 16–18):

```ts
function asDate(d: unknown): string {
  return typeof d === "string" ? d.slice(0, 10) : new Date(d as string).toISOString().slice(0, 10);
}
```

Add to the imports at the top of the file:

```ts
import { asDate } from "@/lib/utils";
```

- [ ] **Step 4: Update `goals.$goalId.edit.tsx`**

Remove the local `asDate` definition (lines 32–34):

```ts
function asDate(d: unknown): string {
  return typeof d === "string" ? d.slice(0, 10) : new Date(d as string).toISOString().slice(0, 10);
}
```

Add to the imports at the top of the file:

```ts
import { asDate } from "@/lib/utils";
```

- [ ] **Step 5: Verify TypeScript compiles**

```bash
pnpm --filter frontend build
```

Expected: no type errors, build succeeds.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/lib/utils.ts frontend/src/routes/habits.\$habitId.tsx \
  frontend/src/routes/goals.index.tsx frontend/src/routes/goals.\$goalId.edit.tsx
git commit -m "refactor(frontend): extract asDate and addDays to shared utils"
```

---

### Task 7: Frontend — extract goal form schemas to `goalSchema.ts`

**Spec:** [2026-06-06-code-review-fixes-design.md § Improvement B](../specs/2026-06-06-code-review-fixes-design.md)

**Files:**
- Create: `frontend/src/lib/goalSchema.ts`
- Modify: `frontend/src/routes/goals.new.tsx`
- Modify: `frontend/src/routes/goals.$goalId.edit.tsx`

- [ ] **Step 1: Create `frontend/src/lib/goalSchema.ts`**

```ts
import { z } from "zod";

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

- [ ] **Step 2: Update `goals.new.tsx` to use the shared schema**

Remove the local `schema` const and `FormValues` type:

```ts
const schema = z.union([
  z.object({ ... }),
  z.object({ ... }).refine(...),
]);
type FormValues = z.infer<typeof schema>;
```

Replace with imports:

```ts
import { newGoalSchema, type NewGoalFormValues } from "@/lib/goalSchema";
```

Update the `useForm` call:

```ts
const form = useForm<NewGoalFormValues>({
  resolver: zodResolver(newGoalSchema),
  defaultValues: { targetType: "streak", targetValue: 10 },
});
const targetType = form.watch("targetType");
```

Update `onSubmit`:

```ts
function onSubmit(data: NewGoalFormValues) {
  if (!habitId) return;
  create.mutate({
    habitId,
    ...data,
    periodStart: data.targetType === "count" ? data.periodStart : null,
  });
}
```

Remove the `z` import if it is no longer used in the file (check — the route `validateSearch` uses `Number()`, not `z`; the `z` import can be dropped).

- [ ] **Step 3: Update `goals.$goalId.edit.tsx` to use the shared schema**

Remove the local `schema` const and `FormValues` type:

```ts
const schema = z.object({ ... }).refine(...);
type FormValues = z.infer<typeof schema>;
```

Replace with imports:

```ts
import { editGoalSchema, type EditGoalFormValues } from "@/lib/goalSchema";
```

Update the `useForm` call:

```ts
const form = useForm<EditGoalFormValues>({ resolver: zodResolver(editGoalSchema) });
```

Update the `form.reset` call inside `useEffect`:

```ts
form.reset({
  title: goal.title,
  targetValue: goal.targetValue,
  targetDate: asDate(goal.targetDate),
  periodStart: goal.periodStart ? asDate(goal.periodStart) : undefined,
} satisfies EditGoalFormValues);
```

Update the `onSubmit` handler type annotation inline:

```ts
form.handleSubmit((data: EditGoalFormValues) =>
  update.mutate({ id, ...data, periodStart: data.periodStart ?? null })
)
```

Remove the `z` import if it is no longer used in the file.

- [ ] **Step 4: Verify TypeScript compiles**

```bash
pnpm --filter frontend build
```

Expected: no type errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/goalSchema.ts frontend/src/routes/goals.new.tsx \
  frontend/src/routes/goals.\$goalId.edit.tsx
git commit -m "refactor(frontend): extract goal form schemas to goalSchema.ts"
```

---

### Task 8: Frontend — fix HabitCalendar UTC/local month mismatch

**Spec:** [2026-06-06-code-review-fixes-design.md § Bug 3](../specs/2026-06-06-code-review-fixes-design.md)

**Files:**
- Modify: `frontend/src/components/HabitCalendar.tsx`

- [ ] **Step 1: Replace UTC-based month initialisation with local date**

In `frontend/src/components/HabitCalendar.tsx`, replace the `useState` initialiser (lines 42–45):

```ts
const [month, setMonth] = useState(() => {
  const n = new Date();
  return { year: n.getUTCFullYear(), month: n.getUTCMonth() };
});
```

with:

```ts
const [month, setMonth] = useState(() => {
  const parts = localToday().split("-").map(Number); // [YYYY, MM, DD]
  return { year: parts[0], month: parts[1] - 1 };   // month is 0-indexed
});
```

`localToday` is already imported at the top of the file.

- [ ] **Step 2: Verify TypeScript compiles**

```bash
pnpm --filter frontend build
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/HabitCalendar.tsx
git commit -m "fix(HabitCalendar): initialise month from local date, not UTC"
```

---

### Task 9: Frontend — 7-day buffer for achieved goals on habit detail page

**Spec:** [2026-06-06-code-review-fixes-design.md § Bug 4](../specs/2026-06-06-code-review-fixes-design.md)

**Files:**
- Modify: `frontend/src/routes/habits.$habitId.tsx`

Depends on Task 6 (`addDays` available in `@/lib/utils`).

- [ ] **Step 1: Update the `activeGoals` filter in `useHabitDetail`**

In `frontend/src/routes/habits.$habitId.tsx`, replace the `activeGoals` computation (lines 48–55):

```ts
const activeGoals = h
  ? h.goals.filter((g: HabitGoal) => {
      const td = asDate(g.targetDate);
      if (td < today) return false;
      if (g.targetType === "count" && g.periodStart && asDate(g.periodStart) > today) return false;
      return true;
    })
  : [];
```

with:

```ts
const sevenDaysAgo = addDays(today, -7);

const activeGoals = h
  ? h.goals.filter((g: HabitGoal) => {
      if (g.achievedAt) {
        // keep recently achieved goals for a 7-day buffer
        return asDate(g.targetDate) >= sevenDaysAgo;
      }
      const td = asDate(g.targetDate);
      if (td < today) return false;
      if (g.targetType === "count" && g.periodStart && asDate(g.periodStart) > today) return false;
      return true;
    })
  : [];
```

`asDate` and `addDays` are already imported from `@/lib/utils` after Task 6.

- [ ] **Step 2: Verify TypeScript compiles**

```bash
pnpm --filter frontend build
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/routes/habits.\$habitId.tsx
git commit -m "fix(habits): show achieved goals for 7-day buffer on habit detail page"
```

---

### Task 10: Frontend — standardise habit query for HabitCombobox in `goals.new.tsx`

**Spec:** [2026-06-06-code-review-fixes-design.md § Improvement C](../specs/2026-06-06-code-review-fixes-design.md)

**Files:**
- Modify: `frontend/src/routes/goals.new.tsx`

- [ ] **Step 1: Replace `listTracked` with `habits.list` in `useNewGoalForm`**

In `frontend/src/routes/goals.new.tsx`, add `localToday` to the import:

```ts
import { localToday } from "@/lib/today";
```

Replace:

```ts
const habits = trpc.habits.listTracked.useQuery({});
```

with:

```ts
const habits = trpc.habits.list.useQuery({
  today: localToday(),
  pageSize: 500,
  sortBy: "name",
  sortDir: "asc",
});
```

- [ ] **Step 2: Update the accessor from `habits.data ?? []` to `habits.data?.items ?? []`**

`habits.list` returns `{ items, total }`, not a flat array. Update every reference to `habits.data` in the component:

Line ~97 (habit name display when `fromHabitId` is set):

```ts
{(habits.data?.items ?? []).find((h) => h.id === fromHabitId)?.name ?? "Loading…"}
```

Line ~102 (HabitCombobox):

```ts
<HabitCombobox
  habits={habits.data?.items ?? []}
  value={habitId}
  onChange={setHabitId}
/>
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
pnpm --filter frontend build
```

Expected: no type errors.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/routes/goals.new.tsx
git commit -m "fix(goals): use habits.list for HabitCombobox in new-goal form"
```
