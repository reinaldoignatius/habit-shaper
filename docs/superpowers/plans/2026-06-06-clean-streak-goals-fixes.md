# Clean Streak + Goals Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix clean streak calculation, add neverRelapsed display signal, bidirectional achievedAt sync, show failed-but-future goals, add live progress + habit filter to goals list, and extract shared goal-progress logic.

**Architecture:** Stats layer changes flow outward — `cleanStreak` takes a single last-relapse date (O(1)), `goalProgress` derives it internally. A new `resolveGoalProgress` helper in `goalCompute.ts` wraps the full computation (date conversion, effectivePeriodStart, finalization) so both `getById` and `goals.list` use identical logic. `goals.list` gains O(1) MAX queries for break+streak goals, bounded queries for others, and a `habitId` filter. `HabitCombobox` is extracted to a shared component with a clearable option.

**Tech Stack:** TypeScript · Drizzle ORM (MySQL) · tRPC · Vitest · React (TanStack Router)

---

## File Map

| File | Change |
|------|--------|
| `backend/src/lib/stats.ts` | `cleanStreak` new signature; `neverRelapsed` in `GoalProgressResult`; `goalProgress` break+streak fix |
| `backend/src/__tests__/stats.test.ts` | Replace `cleanStreak` tests; add `neverRelapsed` + relapse-history tests |
| `backend/src/lib/goalCompute.ts` | **New** — `resolveGoalProgress` shared helper |
| `backend/src/routers/habits.ts` | Drop `createdAt` from `computeStreak`; use `resolveGoalProgress`; bidirectional `achievedAt` sync |
| `backend/src/routers/goals.ts` | `habitId` filter; progress via `resolveGoalProgress` + bounded queries |
| `frontend/src/components/HabitCombobox.tsx` | **New** — extracted from `goals.new.tsx`, adds `clearable` prop |
| `frontend/src/routes/goals.new.tsx` | Import `HabitCombobox` from shared component |
| `frontend/src/components/HabitCard.tsx` | `streak: number | null`; "No relapses" display |
| `frontend/src/components/GoalProgress.tsx` | Add `neverRelapsed?: boolean` prop |
| `frontend/src/routes/habits.$habitId.tsx` | Null streak stat; remove `failed` filter; pass `neverRelapsed` |
| `frontend/src/routes/goals.index.tsx` | `localToday`; habit filter combobox; progress/achieved/neverRelapsed display |

---

## Task 1: Fix `cleanStreak` signature and update `goalProgress` call site

**Context:** `cleanStreak` currently loops backwards through all relapse dates bounded by `createdAt`. New signature takes only the most recent relapse date and computes `daysAvailable(addDays(lastRelapse, 1), today)` — O(1), no loop, no `createdAt` needed. `goalProgress` derives the last relapse from its existing `logDates` array so the interface is unchanged.

**Files:**
- Modify: `backend/src/lib/stats.ts`
- Modify: `backend/src/__tests__/stats.test.ts`

- [ ] **Step 1: Replace the `cleanStreak` describe block in `stats.test.ts`**

Delete the existing `describe("cleanStreak", ...)` block (lines 31–43) and replace with:

```typescript
describe("cleanStreak", () => {
  it("returns null when no relapses have been logged", () => {
    expect(cleanStreak(null, today)).toBeNull();
  });

  it("is 0 when relapsed today", () => {
    expect(cleanStreak(today, today)).toBe(0);
  });

  it("counts days since last relapse", () => {
    // relapsed Jun 2 → clean Jun 3, 4, 5 = 3 days
    expect(cleanStreak("2026-06-02", today)).toBe(3);
  });

  it("counts correctly when last relapse was far back", () => {
    // relapsed May 15 → clean May 16..Jun 5 = 21 days
    expect(cleanStreak("2026-05-15", "2026-06-05")).toBe(21);
  });
});
```

- [ ] **Step 2: Run tests to confirm failures**

```bash
cd /Users/smoldoggo/habit-shaper/backend && npx vitest run --reporter=verbose src/__tests__/stats.test.ts 2>&1 | head -40
```

Expected: 4 failures (wrong number of arguments to `cleanStreak`).

- [ ] **Step 3: Replace `cleanStreak` implementation in `stats.ts`**

Replace the entire `cleanStreak` function (lines 20–34) with:

```typescript
/** Count consecutive relapse-free days ending today. Returns null when no relapses have ever been logged. */
export function cleanStreak(lastRelapseDate: string | null, today: string): number | null {
  if (lastRelapseDate === null) return null;
  return daysAvailable(addDays(lastRelapseDate, 1), today);
}
```

- [ ] **Step 4: Update the break+streak branch in `goalProgress`**

Replace the `if (goal.targetType === "streak")` block with:

```typescript
  if (goal.targetType === "streak") {
    let current: number;
    if (habitType === "build") {
      current = buildStreak(logDates, today);
    } else {
      const lastRelapse = logDates.length > 0 ? logDates.slice().sort().at(-1)! : null;
      current = cleanStreak(lastRelapse, today) ?? daysAvailable(goal.periodStart ?? today, today);
    }
    if (current >= goal.targetValue)
      return { current, target: goal.targetValue, achieved: true, status: "achieved" };
    if (daysAvailable(today, goal.targetDate) < goal.targetValue - current)
      return { current, target: goal.targetValue, achieved: false, status: "failed" };
    return { current, target: goal.targetValue, achieved: false, status: "on_track" };
  }
```

- [ ] **Step 5: Run all stats tests — all should pass**

```bash
cd /Users/smoldoggo/habit-shaper/backend && npx vitest run --reporter=verbose src/__tests__/stats.test.ts
```

Expected: all pass. Verify:
- `"break+streak: achieved"` → `daysAvailable("2026-06-01","2026-06-05")=5`, target=5 → achieved ✓
- `"break+streak: on_track"` → `daysAvailable("2026-06-05","2026-06-05")=1`, target=5, 10 days left → on_track ✓

- [ ] **Step 6: Commit**

```bash
cd /Users/smoldoggo/habit-shaper/backend && git add src/lib/stats.ts src/__tests__/stats.test.ts
git commit -m "fix(stats): cleanStreak takes lastRelapseDate not all logs; O(1) daysAvailable computation"
```

---

## Task 2: Add `neverRelapsed` to `GoalProgressResult`

**Context:** The frontend needs a boolean signal to show "No relapses" instead of "0/30" for break+streak goals where the user has never relapsed. Only `true` for `habitType === "break"` + `targetType === "streak"` + no relapse dates. Always `false` for count goals and build habits.

**Files:**
- Modify: `backend/src/lib/stats.ts`
- Modify: `backend/src/__tests__/stats.test.ts`

- [ ] **Step 1: Add failing tests**

Append inside the `describe("goalProgress – status", ...)` block:

```typescript
  it("break+streak: neverRelapsed true when no relapses", () => {
    const r = goalProgress(
      { targetType: "streak", targetValue: 5, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "break", [], "2026-06-05",
    );
    expect(r.neverRelapsed).toBe(true);
  });

  it("break+streak: neverRelapsed false when relapses exist; current = days since last relapse", () => {
    // relapsed Jun 3 → clean Jun 4, 5 = 2 days
    const r = goalProgress(
      { targetType: "streak", targetValue: 10, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "break", ["2026-06-03"], "2026-06-05",
    );
    expect(r.neverRelapsed).toBe(false);
    expect(r.current).toBe(2);
  });

  it("build+streak: neverRelapsed always false", () => {
    const r = goalProgress(
      { targetType: "streak", targetValue: 5, periodStart: null, targetDate: "2026-06-30" },
      "build", ["2026-06-03", "2026-06-04", "2026-06-05"], "2026-06-05",
    );
    expect(r.neverRelapsed).toBe(false);
  });
```

- [ ] **Step 2: Run to confirm failures**

```bash
cd /Users/smoldoggo/habit-shaper/backend && npx vitest run --reporter=verbose src/__tests__/stats.test.ts 2>&1 | grep -E "FAIL|neverRelapsed"
```

Expected: 3 failures (`neverRelapsed` does not exist).

- [ ] **Step 3: Add `neverRelapsed` to `GoalProgressResult` interface**

```typescript
export interface GoalProgressResult {
  current: number;
  target: number;
  achieved: boolean;
  status: GoalStatus;
  neverRelapsed: boolean;
}
```

- [ ] **Step 4: Update the streak branch to compute and return `neverRelapsed`**

Replace the `if (goal.targetType === "streak")` block:

```typescript
  if (goal.targetType === "streak") {
    let current: number;
    let neverRelapsed = false;
    if (habitType === "build") {
      current = buildStreak(logDates, today);
    } else {
      const lastRelapse = logDates.length > 0 ? logDates.slice().sort().at(-1)! : null;
      neverRelapsed = lastRelapse === null;
      current = cleanStreak(lastRelapse, today) ?? daysAvailable(goal.periodStart ?? today, today);
    }
    if (current >= goal.targetValue)
      return { current, target: goal.targetValue, achieved: true, status: "achieved", neverRelapsed };
    if (daysAvailable(today, goal.targetDate) < goal.targetValue - current)
      return { current, target: goal.targetValue, achieved: false, status: "failed", neverRelapsed };
    return { current, target: goal.targetValue, achieved: false, status: "on_track", neverRelapsed };
  }
```

- [ ] **Step 5: Add `neverRelapsed: false` to all count-goal returns**

The count-goal section has 5 return statements. Each needs `neverRelapsed: false`:

```typescript
  // count goal
  const start = goal.periodStart ?? "0000-01-01";
  const current = logDates.filter((d) => d >= start && d <= goal.targetDate).length;

  if (habitType === "break") {
    if (current > goal.targetValue)
      return { current, target: goal.targetValue, achieved: false, status: "failed", neverRelapsed: false };
    if (today >= goal.targetDate)
      return { current, target: goal.targetValue, achieved: true, status: "achieved", neverRelapsed: false };
    return { current, target: goal.targetValue, achieved: false, status: "on_track", neverRelapsed: false };
  }

  // build + count
  if (current >= goal.targetValue)
    return { current, target: goal.targetValue, achieved: true, status: "achieved", neverRelapsed: false };
  if (today >= goal.targetDate)
    return { current, target: goal.targetValue, achieved: false, status: "failed", neverRelapsed: false };
  if ((goal.targetValue - current) > daysAvailable(today, goal.targetDate))
    return { current, target: goal.targetValue, achieved: false, status: "failed", neverRelapsed: false };
  return { current, target: goal.targetValue, achieved: false, status: "on_track", neverRelapsed: false };
```

- [ ] **Step 6: Run all stats tests — all should pass**

```bash
cd /Users/smoldoggo/habit-shaper/backend && npx vitest run --reporter=verbose src/__tests__/stats.test.ts
```

- [ ] **Step 7: Commit**

```bash
cd /Users/smoldoggo/habit-shaper/backend && git add src/lib/stats.ts src/__tests__/stats.test.ts
git commit -m "feat(stats): add neverRelapsed to GoalProgressResult for break+streak goals"
```

---

## Task 3: Extract `resolveGoalProgress` shared helper

**Context:** `getById` and `goals.list` both need the same sequence: date-string conversion → `effectivePeriodStart` → finalization → `goalProgress` → `finalStatus` override. Extract to `goalCompute.ts` so this logic lives in exactly one place.

**Files:**
- Create: `backend/src/lib/goalCompute.ts`

- [ ] **Step 1: Create `backend/src/lib/goalCompute.ts`**

```typescript
import { goalProgress, GoalProgressResult } from "./stats.js";

function toDateStr(d: Date | string): string {
  return typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10);
}

export function resolveGoalProgress(
  goal: {
    targetType: "streak" | "count";
    targetValue: number;
    periodStart: Date | string | null;
    targetDate: Date | string;
  },
  habitType: "build" | "break",
  habitCreatedAt: Date | string,
  logDates: string[],
  today: string,
): GoalProgressResult {
  const ps = goal.periodStart ? toDateStr(goal.periodStart) : null;
  const td = toDateStr(goal.targetDate);
  const createdAt = toDateStr(habitCreatedAt);

  const effectivePeriodStart =
    goal.targetType === "streak" && habitType === "break" ? (ps ?? createdAt) : ps;

  const finalized = today > td;
  const effectiveToday = finalized ? td : today;

  const progress = goalProgress(
    { targetType: goal.targetType, targetValue: goal.targetValue, periodStart: effectivePeriodStart, targetDate: td },
    habitType,
    logDates,
    effectiveToday,
  );

  const finalStatus = finalized && progress.status === "on_track" ? "failed" : progress.status;
  return { ...progress, status: finalStatus, achieved: finalStatus === "achieved" };
}
```

- [ ] **Step 2: Type-check**

```bash
cd /Users/smoldoggo/habit-shaper/backend && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /Users/smoldoggo/habit-shaper/backend && git add src/lib/goalCompute.ts
git commit -m "feat(stats): extract resolveGoalProgress shared helper to goalCompute.ts"
```

---

## Task 4: Update `habits.ts` — `computeStreak`, `resolveGoalProgress`, `achievedAt` sync, active goals filter

**Context:** Four changes in one file. `computeStreak` drops `createdAt`. `getById`'s goal map is simplified to a single `resolveGoalProgress` call. `achievedAt` gains bidirectional sync. The frontend filter that hides `failed` goals is removed so goals are hidden only when the deadline passes.

**Files:**
- Modify: `backend/src/routers/habits.ts`
- Modify: `frontend/src/routes/habits.$habitId.tsx`

- [ ] **Step 1: Add `resolveGoalProgress` import to `habits.ts`**

Add to the imports at the top:

```typescript
import { resolveGoalProgress } from "../lib/goalCompute.js";
```

- [ ] **Step 2: Replace `computeStreak` function**

```typescript
function computeStreak(type: "build" | "break", logs: string[], t: string): number | null {
  if (type === "build") return buildStreak(logs, t);
  const lastRelapse = logs.length > 0 ? logs.slice().sort().at(-1)! : null;
  return cleanStreak(lastRelapse, t);
}
```

- [ ] **Step 3: Remove `createdAt` from `listTracked` and `list` maps**

In `listTracked` rows.map, replace:
```typescript
        const logs = await loadLogDates(ctx.db, h.id);
        const createdAt = new Date(h.createdAt).toISOString().slice(0, 10);
        return { ...h, streak: computeStreak(h.type, logs, createdAt, t), weekly: weeklyRate(logs, t), monthly: monthlyRate(logs, t), loggedToday: logs.includes(t) };
```
with:
```typescript
        const logs = await loadLogDates(ctx.db, h.id);
        return { ...h, streak: computeStreak(h.type, logs, t), weekly: weeklyRate(logs, t), monthly: monthlyRate(logs, t), loggedToday: logs.includes(t) };
```

Apply the same change in `list` rows.map (same two lines, same replacement).

- [ ] **Step 4: Update `getById` return to drop `createdAt` from `computeStreak`**

`createdAt` stays — still used by `resolveGoalProgress` via `habit.createdAt`. Only remove it from the `computeStreak` call:

```typescript
      return {
        ...habit,
        logDates: logs,
        streak: computeStreak(habit.type, logs, t),
        weekly: weeklyRate(logs, t),
        monthly: monthlyRate(logs, t),
        goals: goalsWithProgress,
      };
```

- [ ] **Step 5: Replace the entire goal-map inside `getById` with `resolveGoalProgress`**

Replace everything from `const goalsWithProgress = await Promise.all(habitGoals.map(async (g: Goal) => {` through the closing `}));` with:

```typescript
      const goalsWithProgress = await Promise.all(habitGoals.map(async (g: Goal) => {
        const finalProgress = resolveGoalProgress(g, habit.type, habit.createdAt, logs, t);

        if (finalProgress.achieved && !g.achievedAt) {
          await ctx.db.update(goals).set({ achievedAt: new Date() }).where(eq(goals.id, g.id));
        } else if (!finalProgress.achieved && g.achievedAt) {
          await ctx.db.update(goals).set({ achievedAt: null }).where(eq(goals.id, g.id));
        }

        return { ...g, progress: finalProgress };
      }));
```

- [ ] **Step 6: Remove the `failed` filter from `activeGoals` in `habits.$habitId.tsx`**

In `useHabitDetail`, replace:

```typescript
  const activeGoals = h
    ? h.goals.filter((g: HabitGoal) => {
        if (g.progress.status === "failed") return false;
        const td = asDate(g.targetDate);
        if (td < today) return false;
        if (g.targetType === "count" && g.periodStart && asDate(g.periodStart) > today) return false;
        return true;
      })
    : [];
```

with:

```typescript
  const activeGoals = h
    ? h.goals.filter((g: HabitGoal) => {
        const td = asDate(g.targetDate);
        if (td < today) return false;
        if (g.targetType === "count" && g.periodStart && asDate(g.periodStart) > today) return false;
        return true;
      })
    : [];
```

- [ ] **Step 7: Type-check both**

```bash
cd /Users/smoldoggo/habit-shaper/backend && npx tsc --noEmit && cd ../frontend && npx tsc --noEmit
```

Expected: no errors. (`streak: number | null` will cause frontend type errors in HabitCard until Task 6.)

- [ ] **Step 8: Run all backend tests**

```bash
cd /Users/smoldoggo/habit-shaper/backend && npm test
```

Expected: all pass.

- [ ] **Step 9: Commit**

```bash
cd /Users/smoldoggo/habit-shaper && git add backend/src/routers/habits.ts frontend/src/routes/habits.\$habitId.tsx
git commit -m "fix(habits): use resolveGoalProgress; bidirectional achievedAt sync; show failed goals until deadline"
```

---

## Task 5: Update `goals.ts` — `habitId` filter + progress via `resolveGoalProgress`

**Context:** Two features added to `goals.list`: (1) optional `habitId` query filter; (2) per-item live progress using `resolveGoalProgress`. Break+streak goals use an O(1) `MAX(logged_date)` query. All other goals use a date-bounded query over `[effectivePeriodStart, targetDate]`.

**Files:**
- Modify: `backend/src/routers/goals.ts`

- [ ] **Step 1: Add imports**

```typescript
import { habits, goals, habitLogs } from "../db/schema.js";
import { resolveGoalProgress } from "../lib/goalCompute.js";
import type { DB } from "../db/client.js";
```

(Remove `gte` and `lt` from the drizzle import if they are no longer referenced elsewhere in the file.)

- [ ] **Step 2: Add `habitId` to the `goals.list` input schema**

Find the `.input(z.object({ ... }).optional())` in `goals.list`. Add:

```typescript
      habitId: z.number().optional(),
```

- [ ] **Step 3: Add `habitId` to query conditions**

In `statusCondition` and main `conditions`, add the habit filter. Find the `conditions` variable:

```typescript
      const conditions = and(
        eq(habits.userId, ctx.userId),
        search
          ? or(like(goals.title, `%${search}%`), like(habits.name, `%${search}%`))
          : undefined,
        type !== "all" ? eq(goals.targetType, type as "streak" | "count") : undefined,
        statusCondition,
        input?.habitId ? eq(goals.habitId, input.habitId) : undefined,
      );
```

- [ ] **Step 4: Add `habitType` and `habitCreatedAt` to the items select**

```typescript
      const items = await ctx.db
        .select({
          id: goals.id,
          habitId: goals.habitId,
          title: goals.title,
          targetType: goals.targetType,
          targetValue: goals.targetValue,
          targetDate: goals.targetDate,
          periodStart: goals.periodStart,
          achievedAt: goals.achievedAt,
          createdAt: goals.createdAt,
          updatedAt: goals.updatedAt,
          habitType: habits.type,
          habitCreatedAt: habits.createdAt,
        })
        .from(goals)
        .innerJoin(habits, eq(goals.habitId, habits.id))
        .where(conditions)
        .orderBy(orderByClause)
        .limit(pageSize)
        .offset(page * pageSize);
```

- [ ] **Step 5: Replace `return { items, total }` with per-item progress computation**

Delete `return { items, total: Number(total) };` and replace with:

```typescript
      const itemsWithProgress = await Promise.all(items.map(async (g) => {
        let logDates: string[];
        if (g.targetType === "streak" && g.habitType === "break") {
          const [row] = await ctx.db
            .select({ d: sql<string | null>`MAX(${habitLogs.loggedDate})` })
            .from(habitLogs)
            .where(eq(habitLogs.habitId, g.habitId));
          const val = row?.d;
          const lastRelapse = val
            ? (typeof val === "string" ? val.slice(0, 10) : new Date(val as unknown as Date).toISOString().slice(0, 10))
            : null;
          logDates = lastRelapse ? [lastRelapse] : [];
        } else {
          const ps = g.periodStart ? new Date(g.periodStart).toISOString().slice(0, 10) : null;
          const td = new Date(g.targetDate).toISOString().slice(0, 10);
          const createdAt = new Date(g.habitCreatedAt).toISOString().slice(0, 10);
          const from = (g.targetType === "streak" && g.habitType === "break" ? (ps ?? createdAt) : ps) ?? "0000-01-01";
          const rows = await ctx.db
            .select({ d: habitLogs.loggedDate })
            .from(habitLogs)
            .where(and(
              eq(habitLogs.habitId, g.habitId),
              sql`${habitLogs.loggedDate} >= ${from}`,
              sql`${habitLogs.loggedDate} <= ${td}`,
            ));
          logDates = rows.map((r) =>
            typeof r.d === "string" ? r.d : new Date(r.d as Date).toISOString().slice(0, 10),
          );
        }

        const finalProgress = resolveGoalProgress(g, g.habitType, g.habitCreatedAt, logDates, today);
        return { ...g, progress: finalProgress };
      }));

      return { items: itemsWithProgress, total: Number(total) };
```

- [ ] **Step 6: Type-check**

```bash
cd /Users/smoldoggo/habit-shaper/backend && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 7: Run all backend tests**

```bash
cd /Users/smoldoggo/habit-shaper/backend && npm test
```

Expected: all pass.

- [ ] **Step 8: Commit**

```bash
cd /Users/smoldoggo/habit-shaper/backend && git add src/routers/goals.ts
git commit -m "feat(goals): habitId filter; live progress via resolveGoalProgress; O(1) MAX for break+streak"
```

---

## Task 6: Extract `HabitCombobox` to shared component

**Context:** `HabitCombobox` is currently defined inline in `goals.new.tsx`. Extract it so `goals.index.tsx` can use it for the habit filter. The `onChange` type widens to `(id: number | undefined) => void` and a `clearable` prop is added — `goals.new.tsx` is unaffected because its `setHabitId` already accepts `undefined`.

**Files:**
- Create: `frontend/src/components/HabitCombobox.tsx`
- Modify: `frontend/src/routes/goals.new.tsx`

- [ ] **Step 1: Create `frontend/src/components/HabitCombobox.tsx`**

```typescript
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { ChevronsUpDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";

export function HabitCombobox({
  habits,
  value,
  onChange,
  clearable = false,
}: {
  habits: { id: number; name: string }[];
  value: number | undefined;
  onChange: (id: number | undefined) => void;
  clearable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = habits.find((h) => h.id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" className="w-full justify-between font-normal">
          {selected ? selected.name : "Select a habit…"}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0">
        <Command>
          <CommandInput placeholder="Search habits…" />
          <CommandList>
            <CommandEmpty>No habit found.</CommandEmpty>
            <CommandGroup>
              {clearable && (
                <CommandItem value="__all__" onSelect={() => { onChange(undefined); setOpen(false); }}>
                  <Check className={cn("mr-2 h-4 w-4", value === undefined ? "opacity-100" : "opacity-0")} />
                  All habits
                </CommandItem>
              )}
              {habits.map((h) => (
                <CommandItem
                  key={h.id}
                  value={h.name}
                  onSelect={() => { onChange(h.id); setOpen(false); }}
                >
                  <Check className={cn("mr-2 h-4 w-4", value === h.id ? "opacity-100" : "opacity-0")} />
                  {h.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
```

- [ ] **Step 2: Update `goals.new.tsx` to import the shared component**

Remove the inline `HabitCombobox` function (lines 45–88). Add the import at the top:

```typescript
import { HabitCombobox } from "@/components/HabitCombobox";
```

The rest of the file is unchanged — `onChange={setHabitId}` still works.

- [ ] **Step 3: Type-check frontend**

```bash
cd /Users/smoldoggo/habit-shaper/frontend && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
cd /Users/smoldoggo/habit-shaper && git add frontend/src/components/HabitCombobox.tsx frontend/src/routes/goals.new.tsx
git commit -m "refactor(frontend): extract HabitCombobox to shared component with clearable prop"
```

---

## Task 7: Frontend — null streak and `neverRelapsed` in habit components

**Context:** `streak` is now `number | null`. `GoalProgressResult` has `neverRelapsed`. Three components need updating.

**Files:**
- Modify: `frontend/src/components/GoalProgress.tsx`
- Modify: `frontend/src/components/HabitCard.tsx`
- Modify: `frontend/src/routes/habits.$habitId.tsx`

- [ ] **Step 1: Add `neverRelapsed` to `GoalProgress.tsx`**

Update the `Props` interface and destructuring:

```typescript
interface Props {
  title: string;
  current: number;
  target: number;
  status: "on_track" | "achieved" | "failed";
  achieved: boolean;
  targetDate: string;
  periodStart?: string;
  neverRelapsed?: boolean;
}

export function GoalProgress({ title, current, target, status, targetDate, periodStart, neverRelapsed }: Props) {
```

Replace the fraction span:

```tsx
          <span className="text-muted-foreground">
            {neverRelapsed ? "No relapses" : `${current}/${target}`}
          </span>
```

- [ ] **Step 2: Update `HabitCard.tsx`**

Change the `streak` prop type:

```typescript
interface Props {
  habit: {
    id: number;
    name: string;
    type: "build" | "break";
    streak: number | null;
    weekly: { completed: number; total: number; missed: number };
    monthly: { completed: number; total: number; missed: number };
  };
  today: string;
  loggedToday: boolean;
}
```

Replace the streak text line:

```tsx
          <p className="text-xs text-muted-foreground">
            {habit.type === "break" && habit.streak === null
              ? "No relapses"
              : `${habit.streak} ${streakLabel}`
            } · {habit.weekly.completed}/7 this week · {habit.monthly.completed}/{habit.monthly.total} this month
          </p>
```

- [ ] **Step 3: Update `habits.$habitId.tsx` — streak stat and GoalProgress**

Replace the `<Stat label={streakLabel} value={h.streak} />` line:

```tsx
        <Stat
          label={streakLabel}
          value={h.type === "break" && h.streak === null ? "—" : (h.streak ?? 0)}
          sub={h.type === "break" && h.streak === null ? "never relapsed" : undefined}
        />
```

Add `neverRelapsed` to the `<GoalProgress>` render:

```tsx
          {activeGoals.map((g: HabitGoal) => (
            <GoalProgress
              key={g.id}
              title={g.title}
              current={g.progress.current}
              target={g.progress.target}
              status={g.progress.status}
              achieved={g.progress.achieved}
              targetDate={asDate(g.targetDate)}
              periodStart={g.periodStart ? asDate(g.periodStart) : undefined}
              neverRelapsed={g.progress.neverRelapsed}
            />
          ))}
```

- [ ] **Step 4: Type-check**

```bash
cd /Users/smoldoggo/habit-shaper/frontend && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
cd /Users/smoldoggo/habit-shaper && git add frontend/src/components/GoalProgress.tsx frontend/src/components/HabitCard.tsx frontend/src/routes/habits.\$habitId.tsx
git commit -m "fix(frontend): handle null streak and neverRelapsed in habit components"
```

---

## Task 8: Goals list UI — habit filter + progress display

**Context:** `goals.list` now supports `habitId` filtering and returns `progress` per item. The goals list page needs a `HabitCombobox` filter (all non-archived habits including untracked), `localToday`, and updated card display: achieved-at date, neverRelapsed text, or progress fraction.

**Files:**
- Modify: `frontend/src/routes/goals.index.tsx`

- [ ] **Step 1: Add imports**

```typescript
import { localToday } from "@/lib/today";
import { HabitCombobox } from "@/components/HabitCombobox";
```

- [ ] **Step 2: Add `habitId` state, `today`, and the all-habits query**

Inside `GoalsList`, add:

```typescript
  const today = localToday();
  const [habitId, setHabitId] = useState<number | undefined>(undefined);

  const allHabits = trpc.habits.list.useQuery({
    today,
    page: 0,
    pageSize: 200,
    sortBy: "name",
    sortDir: "asc",
  });
```

Also add `habitId` to the `useEffect` that resets `page`:

```typescript
  useEffect(() => { setPage(0); }, [status, type, sortBy, sortDir, habitId]);
```

- [ ] **Step 3: Pass `today` and `habitId` to the goals query**

```typescript
  const result = trpc.goals.list.useQuery({
    today,
    page,
    pageSize: PAGE_SIZE,
    search: search || undefined,
    status,
    type,
    sortBy,
    sortDir,
    habitId,
  });
```

- [ ] **Step 4: Add `HabitCombobox` to the filter row**

Inside the `<div className="flex flex-wrap gap-2 items-center">` filters block, add after the existing filters and before the sort controls:

```tsx
        <div className="flex items-center gap-1">
          <span className="text-sm text-muted-foreground">Habit</span>
          <HabitCombobox
            habits={allHabits.data?.items ?? []}
            value={habitId}
            onChange={(id) => { setHabitId(id); setPage(0); }}
            clearable
          />
        </div>
```

- [ ] **Step 5: Add progress/achieved display to each goal card**

Replace the `<CardContent>` block inside `items.map`:

```tsx
        <Card key={g.id}>
          <CardContent className="flex items-center justify-between">
            <div>
              <div className="font-medium">{g.title}</div>
              <div className="text-sm text-muted-foreground">
                {g.targetType} {g.targetValue}
                {g.periodStart
                  ? ` · ${asDate(g.periodStart)} → ${asDate(g.targetDate)}`
                  : ` · by ${asDate(g.targetDate)}`}
              </div>
              {g.progress.achieved ? (
                <div className="text-xs text-green-600">
                  {g.achievedAt ? `Achieved · ${asDate(g.achievedAt)}` : "Achieved"}
                </div>
              ) : g.progress.neverRelapsed ? (
                <div className="text-xs text-muted-foreground">No relapses</div>
              ) : (
                <div className="text-xs text-muted-foreground">
                  {g.progress.current}/{g.progress.target}
                </div>
              )}
            </div>
            <Link to="/goals/$goalId/edit" params={{ goalId: String(g.id) }}>
              <Button variant="outline" size="sm">Edit</Button>
            </Link>
          </CardContent>
        </Card>
```

- [ ] **Step 6: Type-check**

```bash
cd /Users/smoldoggo/habit-shaper/frontend && npx tsc --noEmit
```

Expected: no errors. `g.progress` and `g.progress.neverRelapsed` are inferred from `RouterOutputs["goals"]["list"]["items"][number]`.

- [ ] **Step 7: Run full backend test suite**

```bash
cd /Users/smoldoggo/habit-shaper/backend && npm test
```

Expected: all pass.

- [ ] **Step 8: Commit**

```bash
cd /Users/smoldoggo/habit-shaper && git add frontend/src/routes/goals.index.tsx
git commit -m "feat(goals): habit filter combobox; achieved-at date; neverRelapsed and progress display"
```

---

## Self-Review

**Spec coverage:**
- [x] `cleanStreak` cap removed — Task 1 (O(1) `daysAvailable`, no `createdAt` bound)
- [x] Break-habit streak goals disappear — fixed by Task 1+2 (correct `current`, no false-failed)
- [x] Failed goals with future deadline hidden — Task 4 (remove `failed` filter from `activeGoals`)
- [x] `achievedAt` short-circuit removed + bidirectional sync — Task 4
- [x] `resolveGoalProgress` shared helper — Task 3; used in Tasks 4+5
- [x] Goals list progress — Task 5 (backend) + Task 8 (frontend)
- [x] `neverRelapsed` / "No relapses" display — Task 2 (backend) + Task 7 (GoalProgress, HabitCard) + Task 8 (goals list)
- [x] `localToday` passed to `goals.list` — Task 8
- [x] Habit filter with all habits (including untracked) — Task 5 backend (`habitId` param) + Task 6 (`HabitCombobox` extraction) + Task 8 frontend
- [x] `HabitCombobox` extracted to shared component — Task 6
- [x] Build streak left unbounded — confirmed, `loadLogDates` unchanged for build habits

**Placeholder scan:** None found. Every step has exact code.

**Type consistency:**
- `cleanStreak(lastRelapseDate: string | null, today: string): number | null` — defined Task 1, called in `goalProgress` (Task 2) and `computeStreak` (Task 4) ✓
- `GoalProgressResult.neverRelapsed: boolean` — defined Task 2, returned by `goalProgress` (Task 2), propagated via `resolveGoalProgress` spread (Task 3), consumed in GoalProgress prop (Task 7) and goals list (Task 8) ✓
- `resolveGoalProgress` signature — defined Task 3, called in `getById` as `resolveGoalProgress(g, habit.type, habit.createdAt, logs, t)` (Task 4) and in `goals.list` as `resolveGoalProgress(g, g.habitType, g.habitCreatedAt, logDates, today)` (Task 5) — both match the `{ targetType, targetValue, periodStart: Date|string|null, targetDate: Date|string }` shape ✓
- `HabitCombobox` signature — `onChange: (id: number | undefined) => void` used in `goals.new.tsx` (`setHabitId` already accepts undefined) and `goals.index.tsx` (inline handler) ✓
- `habits.list` items shape — `{ id, name, ... }` satisfies `{ id: number; name: string }[]` expected by `HabitCombobox` ✓
