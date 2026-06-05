# Feedback Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship all 15 user-reported feedback items: form UX, route bug, stat calculation fixes, goal logic, timezone awareness, dashboard improvements, and server-side paginated lists.

**Architecture:** Monorepo — backend (`backend/`) is a Hono/tRPC/Drizzle (MySQL) API; frontend (`frontend/`) is React + TanStack Router (file-based) + shadcn/ui. One DB migration adds `untracked_at`. All list queries become server-side paginated. Frontend passes `localToday()` (local YYYY-MM-DD) to all "today-aware" backend procedures.

**Tech Stack:** TypeScript, tRPC v11, Drizzle ORM 0.36, MySQL2, React 18, TanStack Router v1 (file-based), React Hook Form + Zod, shadcn/ui (Radix), Vitest (backend tests only).

---

## File Map

| File | Change |
|------|--------|
| `frontend/src/routes/login.tsx` | Remove defaultValues |
| `README.md` | Add demo credentials note |
| `frontend/src/routes/habits.new.tsx` | Remove "Currently" paragraph + Badge import |
| `frontend/src/routes/habits.$habitId.edit.tsx` → `habits.$habitId_.edit.tsx` | Rename only |
| `frontend/src/routes/goals.$goalId.edit.tsx` | Add periodStart field; add Zod refine |
| `frontend/src/routes/goals.new.tsx` | Add Zod refine; swap Select → HabitCombobox |
| `backend/src/routers/goals.ts` | Add periodStart guard in create + update |
| `backend/src/lib/stats.ts` | Fix weeklyRate/monthlyRate; add daysAvailable + GoalStatus; rewrite goalProgress |
| `backend/src/__tests__/stats.test.ts` | Add/update tests for all changed functions |
| `frontend/src/lib/today.ts` | New — localToday() utility |
| `backend/src/routers/habits.ts` | Add today param; filter untrackedAt in list; add listAll, untrack, retrack |
| `backend/src/db/schema.ts` | Add untrackedAt column |
| `backend/drizzle/0001_untrack.sql` | Migration SQL |
| `backend/drizzle/meta/_journal.json` | Add migration journal entry |
| `frontend/src/components/HabitCard.tsx` | Add weekly/monthly stats; Untrack button |
| `frontend/src/components/GoalProgress.tsx` | Add status + periodStart props |
| `frontend/src/routes/habits.$habitId.tsx` | Flip break stats; active/past goals toggle; Track button; pass today |
| `frontend/src/routes/index.tsx` | Pass today; empty-state CTA |
| `frontend/src/routes/habits.index.tsx` | Server-side paginated listAll |
| `frontend/src/routes/goals.index.tsx` | Server-side paginated goals.list |
| `backend/src/routers/goals.ts` | Add getById; make list paginated |
| `frontend/src/components/ui/command.tsx` | New — shadcn command |
| `frontend/src/components/ui/popover.tsx` | New — shadcn popover |
| `backend/src/__tests__/routers.test.ts` | Update goals.list call signature |

---

## Task 1: Remove login autofill + README note

**Files:**
- Modify: `frontend/src/routes/login.tsx`
- Modify: `README.md`

- [ ] **Step 1: Remove defaultValues**

In `frontend/src/routes/login.tsx`, change:
```tsx
const form = useForm<FormValues>({
  resolver: zodResolver(schema),
  defaultValues: { email: "demo@example.com", password: "password123" },
});
```
to:
```tsx
const form = useForm<FormValues>({
  resolver: zodResolver(schema),
});
```

- [ ] **Step 2: Add demo credentials note to README**

Open `README.md` and add to the "Running locally" or top-level section:
```md
> **Demo credentials (seeded by `npm run db:seed`):** `demo@example.com` / `password123`
```

- [ ] **Step 3: Commit**
```bash
git add frontend/src/routes/login.tsx README.md
git commit -m "fix(login): remove prefilled demo credentials; document in README"
```

---

## Task 2: Remove "Currently" label from New Habit form

**Files:**
- Modify: `frontend/src/routes/habits.new.tsx`

- [ ] **Step 1: Delete the redundant paragraph and unused import**

Remove from `habits.new.tsx`:
```tsx
<p className="text-xs text-muted-foreground">
  Currently: <Badge variant={type === "build" ? "default" : "destructive"}>{type}</Badge>
</p>
```
Also remove the import line:
```tsx
import { Badge } from "@/components/ui/badge";
```

- [ ] **Step 2: Commit**
```bash
git add frontend/src/routes/habits.new.tsx
git commit -m "fix(habits.new): remove redundant 'Currently' label below type buttons"
```

---

## Task 3: Fix Edit Habit route (TanStack Router nesting bug)

**Files:**
- Rename: `frontend/src/routes/habits.$habitId.edit.tsx` → `frontend/src/routes/habits.$habitId_.edit.tsx`

**Why:** File-based routing treats `habits.$habitId.edit.tsx` as a child of `habits.$habitId.tsx`. Because the detail component has no `<Outlet />`, the edit page never renders — the URL changes but the detail UI stays. The trailing underscore (`$habitId_`) escapes the parent layout.

- [ ] **Step 1: Rename the file**
```bash
git mv "frontend/src/routes/habits.\$habitId.edit.tsx" "frontend/src/routes/habits.\$habitId_.edit.tsx"
```

- [ ] **Step 2: Verify the createFileRoute string stays unchanged**

Open `frontend/src/routes/habits.$habitId_.edit.tsx`. The `createFileRoute` path string should remain:
```tsx
export const Route = createFileRoute("/habits/$habitId/edit")({ component: () => (
  <ProtectedRoute><EditHabit /></ProtectedRoute>
) });
```
The URL path `/habits/$habitId/edit` does not change — only the file name does.

- [ ] **Step 3: Commit**
```bash
git add "frontend/src/routes/habits.\$habitId_.edit.tsx"
git commit -m "fix(habits.edit): rename route file to escape parent layout nesting"
```

---

## Task 4: Add period start to Edit Goal form + validation

**Files:**
- Modify: `frontend/src/routes/goals.$goalId.edit.tsx`
- Modify: `frontend/src/routes/goals.new.tsx`
- Modify: `backend/src/routers/goals.ts`

### 4a — Backend guard

- [ ] **Step 1: Add period start ≤ target date guard in goals router**

In `backend/src/routers/goals.ts`, add this check inside both `create` and `update` mutations, immediately before the `toDate()` calls:
```ts
if (input.periodStart && input.targetDate && input.periodStart > input.targetDate) {
  throw new TRPCError({
    code: "BAD_REQUEST",
    message: "Period start must be on or before target date",
  });
}
```

- [ ] **Step 2: Commit backend**
```bash
git add backend/src/routers/goals.ts
git commit -m "fix(goals): reject period start later than target date in backend"
```

### 4b — Frontend: edit form

- [ ] **Step 3: Expand schema in goals.$goalId.edit.tsx**

Replace the schema:
```ts
const schema = z.object({
  title: z.string().min(1, "Title is required").max(255),
  targetValue: z.coerce.number().int().positive("Must be a positive integer"),
  targetDate: z.string().min(1, "Target date is required"),
  periodStart: z.string().optional(),
}).refine(
  (data) => !data.periodStart || data.periodStart <= data.targetDate,
  { message: "Period start must be on or before target date", path: ["periodStart"] },
);
type FormValues = z.infer<typeof schema>;
```

- [ ] **Step 4: Pre-fill periodStart in useEffect**

```tsx
useEffect(() => {
  if (goal)
    form.reset({
      title: goal.title,
      targetValue: goal.targetValue,
      targetDate: asDate(goal.targetDate),
      periodStart: goal.periodStart ? asDate(goal.periodStart) : undefined,
    });
}, [goal]);
```

- [ ] **Step 5: Add periodStart field (visible only for count goals)**

Insert between the `targetValue` field and the `targetDate` field:
```tsx
{goal.targetType === "count" && (
  <FormField control={form.control} name="periodStart" render={({ field }) => (
    <FormItem>
      <FormLabel>Period start</FormLabel>
      <FormControl><Input type="date" {...field} /></FormControl>
      <FormMessage />
    </FormItem>
  )} />
)}
```

- [ ] **Step 6: Pass periodStart in the update mutation**

Update `onSubmit` handler:
```tsx
<form className="space-y-4" onSubmit={form.handleSubmit((data) =>
  update.mutate({ id, ...data, periodStart: data.periodStart ?? null })
)}>
```

- [ ] **Step 7: Add Zod refine to goals.new.tsx count schema variant**

In `goals.new.tsx`, update the `count` variant:
```ts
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
```

- [ ] **Step 8: Commit frontend**
```bash
git add frontend/src/routes/goals.\$goalId.edit.tsx frontend/src/routes/goals.new.tsx
git commit -m "fix(goals): add period start to edit form; validate period start ≤ target date"
```

---

## Task 5: Fix missed count — exclude future days

**Files:**
- Modify: `backend/src/lib/stats.ts`
- Modify: `backend/src/__tests__/stats.test.ts`

- [ ] **Step 1: Write failing tests**

In `backend/src/__tests__/stats.test.ts`, add to the existing `describe("weeklyRate")` block:
```ts
it("does not count future days as missed (Friday = 5 days elapsed in week)", () => {
  // 2026-06-05 is Friday; week Mon 06-01..Sun 06-07; 5 days elapsed (Mon–Fri)
  const r = weeklyRate([], "2026-06-05");
  expect(r.missed).toBe(5);
  expect(r.total).toBe(7);
});
```

Add to `describe("monthlyRate")`:
```ts
it("does not count future days as missed (June 5 = 5 days elapsed)", () => {
  const r = monthlyRate([], "2026-06-05");
  expect(r.missed).toBe(5);
  expect(r.total).toBe(30);
});
```

Run:
```bash
cd backend && npm test 2>&1 | tail -20
```
Expected: 2 new tests FAIL (missed returns 7 and 30 currently).

- [ ] **Step 2: Fix weeklyRate**

Replace the `weeklyRate` function body:
```ts
export function weeklyRate(logDates: string[], today: string): RateResult {
  const start = isoWeekStart(today);
  const end = addDays(start, 6);
  const completed = logDates.filter((d) => d >= start && d <= end).length;
  const cappedEnd = today <= end ? today : end;
  const daysElapsed =
    (new Date(`${cappedEnd}T00:00:00Z`).getTime() -
      new Date(`${start}T00:00:00Z`).getTime()) /
      86_400_000 + 1;
  const missed = daysElapsed - completed;
  return { completed, total: 7, missed };
}
```

- [ ] **Step 3: Fix monthlyRate**

Replace the `monthlyRate` function body:
```ts
export function monthlyRate(logDates: string[], today: string): RateResult {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const prefix = today.slice(0, 7);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const completed = logDates.filter((d) => d.startsWith(prefix)).length;
  const dayOfMonth = Number(today.slice(8, 10));
  const missed = dayOfMonth - completed;
  return { completed, total: daysInMonth, missed };
}
```

- [ ] **Step 4: Run tests**
```bash
cd backend && npm test 2>&1 | tail -20
```
Expected: all tests PASS.

- [ ] **Step 5: Commit**
```bash
git add backend/src/lib/stats.ts backend/src/__tests__/stats.test.ts
git commit -m "fix(stats): exclude future days from missed count in weekly/monthly rate"
```

---

## Task 6: Fix goal status logic (on_track / achieved / failed)

**Files:**
- Modify: `backend/src/lib/stats.ts`
- Modify: `backend/src/__tests__/stats.test.ts`

- [ ] **Step 1: Write failing tests**

Add a new `describe("goalProgress – status")` block in `stats.test.ts`:
```ts
describe("goalProgress – status", () => {
  it("break+count: on_track when under limit before deadline", () => {
    const r = goalProgress(
      { targetType: "count", targetValue: 3, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "break", ["2026-06-02"], "2026-06-05",
    );
    expect(r.status).toBe("on_track");
    expect(r.achieved).toBe(false);
  });

  it("break+count: failed when count exceeds targetValue", () => {
    const r = goalProgress(
      { targetType: "count", targetValue: 1, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "break", ["2026-06-02", "2026-06-04"], "2026-06-05",
    );
    expect(r.status).toBe("failed");
    expect(r.achieved).toBe(false);
  });

  it("break+count: achieved when at deadline without exceeding", () => {
    const r = goalProgress(
      { targetType: "count", targetValue: 3, periodStart: "2026-06-01", targetDate: "2026-06-05" },
      "break", ["2026-06-02"], "2026-06-05",
    );
    expect(r.status).toBe("achieved");
    expect(r.achieved).toBe(true);
  });

  it("streak: failed when days remaining < days needed", () => {
    // need 30-streak, current=5, daysAvailable("2026-06-05","2026-06-14")=10, need 25 → failed
    const logs = ["2026-06-01","2026-06-02","2026-06-03","2026-06-04","2026-06-05"];
    const r = goalProgress(
      { targetType: "streak", targetValue: 30, periodStart: null, targetDate: "2026-06-14" },
      "build", logs, "2026-06-05",
    );
    expect(r.status).toBe("failed");
  });

  it("streak: on_track when days remaining >= days needed", () => {
    const logs = ["2026-06-01","2026-06-02","2026-06-03","2026-06-04","2026-06-05"];
    const r = goalProgress(
      { targetType: "streak", targetValue: 8, periodStart: null, targetDate: "2026-06-14" },
      "build", logs, "2026-06-05",
    );
    // need 3 more, 10 days available → on_track
    expect(r.status).toBe("on_track");
  });

  it("build+count: failed when deadline passed without reaching target", () => {
    const r = goalProgress(
      { targetType: "count", targetValue: 10, periodStart: "2026-05-01", targetDate: "2026-06-04" },
      "build", ["2026-05-01","2026-05-02"], "2026-06-05",
    );
    expect(r.status).toBe("failed");
  });

  it("build+count: failed when impossible to log enough before deadline", () => {
    // need 10, have 2, today=Jun 5, targetDate=Jun 10 → daysAvailable=6 but need 8 more → impossible
    const r = goalProgress(
      { targetType: "count", targetValue: 10, periodStart: "2026-06-01", targetDate: "2026-06-10" },
      "build", ["2026-06-01","2026-06-02"], "2026-06-05",
    );
    expect(r.status).toBe("failed");
  });
});
```

Also update the existing `break count goal: achieved while relapses stay <= target` test — it will now be `on_track`, not `achieved`:
```ts
it("break count goal: on_track while relapses stay <= target before deadline", () => {
  const r = goalProgress(
    { targetType: "count", targetValue: 3, periodStart: "2026-06-01", targetDate: "2026-06-30" },
    "break", ["2026-06-02", "2026-06-04"], "2026-06-05",
  );
  expect(r.current).toBe(2);
  expect(r.status).toBe("on_track");
  expect(r.achieved).toBe(false);
});
```

Run: `cd backend && npm test 2>&1 | tail -30`
Expected: new tests FAIL (no `status` property yet).

- [ ] **Step 2: Add GoalStatus type, daysAvailable, and update GoalProgressResult**

Add to `backend/src/lib/stats.ts`, before `GoalProgressResult`:
```ts
export type GoalStatus = "on_track" | "achieved" | "failed";

/** Inclusive calendar days from today to targetDate (min 0). */
export function daysAvailable(today: string, targetDate: string): number {
  const diff =
    (new Date(`${targetDate}T00:00:00Z`).getTime() -
      new Date(`${today}T00:00:00Z`).getTime()) /
    86_400_000;
  return Math.max(0, Math.floor(diff) + 1);
}
```

Update `GoalProgressResult`:
```ts
export interface GoalProgressResult {
  current: number;
  target: number;
  achieved: boolean;
  status: GoalStatus;
}
```

- [ ] **Step 3: Rewrite goalProgress**

Replace the entire `goalProgress` function:
```ts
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
    if (current >= goal.targetValue)
      return { current, target: goal.targetValue, achieved: true, status: "achieved" };
    if (daysAvailable(today, goal.targetDate) < goal.targetValue - current)
      return { current, target: goal.targetValue, achieved: false, status: "failed" };
    return { current, target: goal.targetValue, achieved: false, status: "on_track" };
  }

  // count goal
  const start = goal.periodStart ?? "0000-01-01";
  const current = logDates.filter((d) => d >= start && d <= goal.targetDate).length;

  if (habitType === "break") {
    if (current > goal.targetValue)
      return { current, target: goal.targetValue, achieved: false, status: "failed" };
    if (today >= goal.targetDate)
      return { current, target: goal.targetValue, achieved: true, status: "achieved" };
    return { current, target: goal.targetValue, achieved: false, status: "on_track" };
  }

  // build + count
  if (current >= goal.targetValue)
    return { current, target: goal.targetValue, achieved: true, status: "achieved" };
  if (today >= goal.targetDate)
    return { current, target: goal.targetValue, achieved: false, status: "failed" };
  if ((goal.targetValue - current) > daysAvailable(today, goal.targetDate))
    return { current, target: goal.targetValue, achieved: false, status: "failed" };
  return { current, target: goal.targetValue, achieved: false, status: "on_track" };
}
```

- [ ] **Step 4: Run all backend tests**
```bash
cd backend && npm test 2>&1 | tail -30
```
Expected: all tests PASS.

- [ ] **Step 5: Commit**
```bash
git add backend/src/lib/stats.ts backend/src/__tests__/stats.test.ts
git commit -m "fix(stats): add goal status (on_track/achieved/failed); detect streak impossibility"
```

---

## Task 7: Update GoalProgress component + habit detail fixes

**Files:**
- Modify: `frontend/src/components/GoalProgress.tsx`
- Modify: `frontend/src/routes/habits.$habitId.tsx`

### 7a — GoalProgress component

- [ ] **Step 1: Rewrite GoalProgress.tsx**

```tsx
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface Props {
  title: string;
  current: number;
  target: number;
  status: "on_track" | "achieved" | "failed";
  achieved: boolean;
  targetDate: string;
  periodStart?: string;
}

export function GoalProgress({ title, current, target, status, targetDate, periodStart }: Props) {
  const pct = Math.min(100, Math.round((current / target) * 100));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span>{title}</span>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">{current}/{target}</span>
          {status === "achieved" && <Badge variant="default" className="bg-green-600">Done ✓</Badge>}
          {status === "failed" && <Badge variant="destructive">Failed ✗</Badge>}
        </div>
      </div>
      <Progress
        value={pct}
        className={cn(
          status === "achieved" && "[&>div]:bg-green-600",
          status === "failed" && "[&>div]:bg-red-600",
        )}
      />
      <p className="text-xs text-muted-foreground">
        {periodStart ? `${periodStart} → ${targetDate}` : `by ${targetDate}`}
      </p>
    </div>
  );
}
```

### 7b — Habit detail page

- [ ] **Step 2: Rewrite habits.$habitId.tsx with UI/logic split + corrected active goals filter**

> **Prerequisite:** Tasks 8, 9, and 10 must be complete before this step. They provide `localToday`, the `untrackedAt` schema column, and `habits.retrack`.

Replace the entire file content of `frontend/src/routes/habits.$habitId.tsx`. The component is split into a logic hook, a pure UI component, and a thin route wrapper — following the pattern used in `goals.new.tsx` and `HabitCalendar.tsx`.

```tsx
import { useState } from "react";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { localToday } from "@/lib/today";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { HabitCalendar } from "@/components/HabitCalendar";
import { GoalProgress } from "@/components/GoalProgress";

export const Route = createFileRoute("/habits/$habitId")({
  component: () => <ProtectedRoute><HabitDetail /></ProtectedRoute>,
});

function asDate(d: unknown): string {
  return typeof d === "string" ? d.slice(0, 10) : new Date(d as string).toISOString().slice(0, 10);
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded border p-3 text-center">
      <p className="text-2xl font-semibold">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

// ─── Logic ────────────────────────────────────────────────────────────────────

function useHabitDetail(id: number) {
  const today = localToday();
  const utils = trpc.useUtils();
  const habitQuery = trpc.habits.getById.useQuery({ id, today });
  const [showAll, setShowAll] = useState(false);

  const retrack = trpc.habits.retrack.useMutation({
    onSuccess: () => {
      utils.habits.getById.invalidate({ id });
      utils.habits.list.invalidate();
    },
  });

  const h = habitQuery.data;

  // Active: period is current, not already resolved
  const activeGoals = h
    ? h.goals.filter((g) => {
        if (g.achievedAt || g.progress.status === "failed") return false;
        const td = asDate(g.targetDate);
        if (td < today) return false;
        if (g.targetType === "count" && g.periodStart && asDate(g.periodStart) > today) return false;
        return true;
      })
    : [];

  // Past/inactive: everything that doesn't qualify as active
  const pastGoals = h
    ? h.goals.filter((g) => {
        if (g.achievedAt || g.progress.status === "failed") return true;
        const td = asDate(g.targetDate);
        if (td < today) return true;
        if (g.targetType === "count" && g.periodStart && asDate(g.periodStart) > today) return true;
        return false;
      })
    : [];

  return {
    isLoading: habitQuery.isLoading,
    h,
    today,
    showAll,
    toggleShowAll: () => setShowAll((v) => !v),
    activeGoals,
    pastGoals,
    visibleGoals: showAll ? (h?.goals ?? []) : activeGoals,
    retrack,
  };
}

// ─── UI ───────────────────────────────────────────────────────────────────────

type DetailState = ReturnType<typeof useHabitDetail>;

function HabitDetailView(props: DetailState & { h: NonNullable<DetailState["h"]> }) {
  const { h, today, showAll, toggleShowAll, activeGoals, pastGoals, visibleGoals, retrack } = props;
  const { habitId } = useParams({ from: "/habits/$habitId" });

  const streakLabel = h.type === "build" ? "day streak" : "days clean";
  const weekDisplay = h.type === "break" ? `${7 - h.weekly.completed}/7` : `${h.weekly.completed}/7`;
  const weekSub = h.type === "break" ? `${h.weekly.completed} relapsed` : `${h.weekly.missed} missed`;
  const monthDisplay = h.type === "break"
    ? `${h.monthly.total - h.monthly.completed}/${h.monthly.total}`
    : `${h.monthly.completed}/${h.monthly.total}`;
  const monthSub = h.type === "break" ? `${h.monthly.completed} relapsed` : `${h.monthly.missed} missed`;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">{h.name}</h1>
          <p className="text-sm text-muted-foreground">{h.type} habit</p>
        </div>
        <div className="flex gap-2">
          {h.untrackedAt && (
            <Button variant="default" size="sm" disabled={retrack.isPending}
              onClick={() => retrack.mutate({ id: h.id })}>
              Track
            </Button>
          )}
          <Link to="/habits/$habitId/edit" params={{ habitId }}>
            <Button variant="outline" size="sm">Edit</Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label={streakLabel} value={h.streak} />
        <Stat label="This week" value={weekDisplay} sub={weekSub} />
        <Stat label="This month" value={monthDisplay} sub={monthSub} />
      </div>

      <Card>
        <CardHeader><CardTitle>Calendar</CardTitle></CardHeader>
        <CardContent>
          <HabitCalendar habitId={h.id} habitType={h.type} logDates={h.logDates.map(asDate)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Goals</CardTitle>
          <div className="flex items-center gap-2">
            {pastGoals.length > 0 && (
              <Button variant="ghost" size="sm" onClick={toggleShowAll}>
                {showAll ? "Hide past" : `Show all (${pastGoals.length})`}
              </Button>
            )}
            <Link to="/goals/new" search={{ habitId: h.id }}>
              <Button size="sm" variant="outline">Add goal</Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {visibleGoals.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {activeGoals.length === 0 && pastGoals.length > 0
                ? "No active goals."
                : "No goals yet."}
            </p>
          )}
          {visibleGoals.map((g) => (
            <GoalProgress
              key={g.id}
              title={g.title}
              current={g.progress.current}
              target={g.progress.target}
              status={g.progress.status}
              achieved={g.progress.achieved}
              targetDate={asDate(g.targetDate)}
              periodStart={g.periodStart ? asDate(g.periodStart) : undefined}
            />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Route component ─────────────────────────────────────────────────────────

function HabitDetail() {
  const { habitId } = useParams({ from: "/habits/$habitId" });
  const id = Number(habitId);
  const state = useHabitDetail(id);
  if (state.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!state.h) return <p>Not found.</p>;
  return <HabitDetailView {...state} h={state.h} />;
}
```

- [ ] **Step 3: Commit**
```bash
git add frontend/src/components/GoalProgress.tsx frontend/src/routes/habits.\$habitId.tsx
git commit -m "feat(goals): status badges + period start; fix break habit stats display; active/past toggle"
```

---

## Task 8: Timezone awareness — localToday() + backend today param

**Files:**
- Create: `frontend/src/lib/today.ts`
- Modify: `frontend/src/components/HabitCalendar.tsx`
- Modify: `frontend/src/routes/index.tsx`
- Modify: `backend/src/routers/habits.ts`

### 8a — Frontend utility

- [ ] **Step 1: Create frontend/src/lib/today.ts**
```ts
/** Returns the current local date as YYYY-MM-DD. */
export function localToday(): string {
  return new Intl.DateTimeFormat("en-CA").format(new Date());
}
```

- [ ] **Step 2: Fix HabitCalendar today detection**

In `frontend/src/components/HabitCalendar.tsx`, change:
```ts
const todayStr = ymd(new Date());
```
to:
```ts
import { localToday } from "@/lib/today";
// inside useHabitCalendar:
const todayStr = localToday();
```

Remove the `ymd` helper if it is no longer used elsewhere in the file. Check: `ymd` is also used in `buildGrid` cells, which is fine because those are UTC-based date strings computed from `Date.UTC(year, month, d)` — they produce the same strings as local dates within the same calendar month. Keep `ymd` for that use only.

- [ ] **Step 3: Commit utility + calendar fix**
```bash
git add frontend/src/lib/today.ts frontend/src/components/HabitCalendar.tsx
git commit -m "feat(timezone): add localToday() utility; fix calendar today marker to use local date"
```

### 8b — Backend today param

- [ ] **Step 4: Add optional today param to habits.list and habits.getById**

In `backend/src/routers/habits.ts`:

Change `list`:
```ts
list: protectedProcedure
  .input(z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).optional())
  .query(async ({ ctx, input }) => {
    const t = input?.today ?? today();
    const rows = await ctx.db.select().from(habits).where(
      and(eq(habits.userId, ctx.userId), isNull(habits.archivedAt), isNull(habits.untrackedAt))
    );
    return Promise.all(rows.map(async (h: any) => {
      const logs = await loadLogDates(ctx.db, h.id);
      const createdAt = new Date(h.createdAt).toISOString().slice(0, 10);
      return { ...h, streak: computeStreak(h.type, logs, createdAt, t), weekly: weeklyRate(logs, t), monthly: monthlyRate(logs, t), loggedToday: logs.includes(t) };
    }));
  }),
```

Note: `isNull(habits.untrackedAt)` requires importing `untrackedAt` from the schema — this is added in Task 9. For now, skip that filter; add it in Task 9.

Change `getById`:
```ts
getById: protectedProcedure
  .input(z.object({ id: z.number(), today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }))
  .query(async ({ ctx, input }) => {
    const habit = await requireOwnHabit(ctx, input.id);
    const logs = await loadLogDates(ctx.db, habit.id);
    const t = input.today ?? today();
    const createdAt = new Date(habit.createdAt).toISOString().slice(0, 10);
    const habitGoals = await ctx.db.select().from(goals).where(eq(goals.habitId, habit.id));

    const goalsWithProgress = await Promise.all(habitGoals.map(async (g: any) => {
      const ps = g.periodStart ? new Date(g.periodStart).toISOString().slice(0, 10) : null;
      const td = new Date(g.targetDate).toISOString().slice(0, 10);

      // Short-circuit: already locked as achieved (prevents streak regressions)
      if (g.achievedAt) {
        return { ...g, progress: { current: g.targetValue, target: g.targetValue, achieved: true, status: "achieved" as const } };
      }

      // For past goals, snapshot at their deadline rather than computing against today
      const finalized = t > td;
      const effectiveToday = finalized ? td : t;

      const progress = goalProgress(
        { targetType: g.targetType, targetValue: g.targetValue, periodStart: ps, targetDate: td },
        habit.type, logs, effectiveToday,
      );

      // Streak edge case: streak = target-1 exactly at targetDate gives on_track; override to failed
      const finalStatus = finalized && progress.status === "on_track" ? "failed" : progress.status;
      const finalProgress = { ...progress, status: finalStatus, achieved: finalStatus === "achieved" };

      // Lazily lock achievedAt — fires at most once per goal
      if (finalProgress.achieved) {
        await ctx.db.update(goals).set({ achievedAt: new Date() }).where(eq(goals.id, g.id));
      }

      return { ...g, progress: finalProgress };
    }));

    return {
      ...habit,
      logDates: logs,
      streak: computeStreak(habit.type, logs, createdAt, t),
      weekly: weeklyRate(logs, t),
      monthly: monthlyRate(logs, t),
      goals: goalsWithProgress,
    };
  }),
```

- [ ] **Step 5: Update dashboard to pass localToday()**

In `frontend/src/routes/index.tsx`, change:
```ts
function todayStr() { return new Date().toISOString().slice(0, 10); }
```
Remove that function and instead:
```tsx
import { localToday } from "@/lib/today";
// inside Dashboard component:
const today = localToday();
const habits = trpc.habits.list.useQuery({ today });
```

Pass `today` to `HabitCard`:
```tsx
<HabitCard key={h.id} habit={h} today={today} loggedToday={h.loggedToday} />
```

- [ ] **Step 6: Commit**
```bash
git add backend/src/routers/habits.ts frontend/src/routes/index.tsx
git commit -m "feat(timezone): pass local today from client to habits.list and habits.getById"
```

---

## Task 9: Schema migration — untrackedAt

**Files:**
- Modify: `backend/src/db/schema.ts`
- Create: `backend/drizzle/0001_untrack.sql`
- Modify: `backend/drizzle/meta/_journal.json`

- [ ] **Step 1: Add untrackedAt to schema**

In `backend/src/db/schema.ts`, update the `habits` table definition:
```ts
export const habits = mysqlTable("habits", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  type: mysqlEnum("type", ["build", "break"]).notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  archivedAt: timestamp("archived_at"),
  untrackedAt: timestamp("untracked_at"),
});
```

- [ ] **Step 2: Write migration SQL**

Create `backend/drizzle/0001_untrack.sql`:
```sql
ALTER TABLE `habits` ADD COLUMN `untracked_at` timestamp NULL;
```

- [ ] **Step 3: Update migration journal**

Edit `backend/drizzle/meta/_journal.json` — add the new entry:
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
    }
  ]
}
```

- [ ] **Step 4: Commit**
```bash
git add backend/src/db/schema.ts backend/drizzle/0001_untrack.sql backend/drizzle/meta/_journal.json
git commit -m "feat(db): add untracked_at column to habits for dashboard visibility toggle"
```

---

## Task 10: Backend — habits.list untracked filter + listAll + untrack/retrack

**Files:**
- Modify: `backend/src/routers/habits.ts`

- [ ] **Step 1: Update imports in habits.ts**

Add to drizzle-orm imports: `like, asc, desc, sql`
```ts
import { and, eq, isNull, like, asc, desc, sql } from "drizzle-orm";
```

- [ ] **Step 2: Add untrackedAt filter to habits.list**

The `list` procedure already has the `untrackedAt` filter placeholder from Task 8. Ensure it reads:
```ts
and(eq(habits.userId, ctx.userId), isNull(habits.archivedAt), isNull(habits.untrackedAt))
```
This works now that `untrackedAt` is in the schema.

- [ ] **Step 3: Add listAll, untrack, retrack to the router**

Add these three procedures inside `habitsRouter`:
```ts
listAll: protectedProcedure
  .input(z.object({
    today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    page: z.number().int().min(0).default(0),
    pageSize: z.number().int().min(1).max(100).default(10),
    search: z.string().max(255).optional(),
    filter: z.enum(["all", "build", "break"]).default("all"),
    sort: z.enum(["newest", "name"]).default("newest"),
  }))
  .query(async ({ ctx, input }) => {
    const conditions = and(
      eq(habits.userId, ctx.userId),
      isNull(habits.archivedAt),
      input.search ? like(habits.name, `%${input.search}%`) : undefined,
      input.filter !== "all" ? eq(habits.type, input.filter as "build" | "break") : undefined,
    );

    const [{ total }] = await ctx.db
      .select({ total: sql<number>`count(*)` })
      .from(habits)
      .where(conditions);

    const orderByClause = input.sort === "name" ? asc(habits.name) : desc(habits.createdAt);
    const rows = await ctx.db
      .select()
      .from(habits)
      .where(conditions)
      .orderBy(orderByClause)
      .limit(input.pageSize)
      .offset(input.page * input.pageSize);

    const t = input.today;
    const items = await Promise.all(rows.map(async (h: any) => {
      const logs = await loadLogDates(ctx.db, h.id);
      const createdAt = new Date(h.createdAt).toISOString().slice(0, 10);
      return { ...h, streak: computeStreak(h.type, logs, createdAt, t), weekly: weeklyRate(logs, t), monthly: monthlyRate(logs, t), loggedToday: logs.includes(t) };
    }));

    return { items, total: Number(total) };
  }),

untrack: protectedProcedure
  .input(z.object({ id: z.number() }))
  .mutation(async ({ ctx, input }) => {
    await requireOwnHabit(ctx, input.id);
    await ctx.db.update(habits).set({ untrackedAt: new Date() }).where(eq(habits.id, input.id));
  }),

retrack: protectedProcedure
  .input(z.object({ id: z.number() }))
  .mutation(async ({ ctx, input }) => {
    await requireOwnHabit(ctx, input.id);
    await ctx.db.update(habits).set({ untrackedAt: null }).where(eq(habits.id, input.id));
  }),
```

- [ ] **Step 4: Commit**
```bash
git add backend/src/routers/habits.ts
git commit -m "feat(habits): add listAll (paginated), untrack, retrack endpoints"
```

---

## Task 11: Frontend — dashboard improvements + HabitCard stats + untrack

**Files:**
- Modify: `frontend/src/components/HabitCard.tsx`
- Modify: `frontend/src/routes/index.tsx`

### 11a — HabitCard: add stats + Untrack button

- [ ] **Step 1: Update HabitCard Props and component**

Replace the full content of `frontend/src/components/HabitCard.tsx`:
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
    weekly: { completed: number; total: number; missed: number };
    monthly: { completed: number; total: number; missed: number };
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
  const untrack = trpc.habits.untrack.useMutation({
    onSuccess: () => utils.habits.list.invalidate(),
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
          <p className="text-xs text-muted-foreground">
            {habit.streak} {streakLabel} · {habit.weekly.completed}/7 this week · {habit.monthly.completed}/{habit.monthly.total} this month
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={untrack.isPending}
            onClick={() => untrack.mutate({ id: habit.id })}
          >
            Untrack
          </Button>
          <Button
            variant={loggedToday ? "outline" : "default"}
            size="sm"
            disabled={toggle.isPending}
            onClick={() => toggle.mutate({ habitId: habit.id, date: today })}
          >
            {actionLabel}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
```

### 11b — Dashboard: empty-state CTA

- [ ] **Step 2: Update index.tsx empty state**

In `frontend/src/routes/index.tsx`, replace:
```tsx
if (!habits.data || habits.data.length === 0)
  return <p className="text-muted-foreground">No habits yet. Create one under Habits.</p>;
```
with:
```tsx
if (!habits.data || habits.data.length === 0)
  return (
    <div className="text-center space-y-3 mt-16">
      <p className="text-muted-foreground">No habits tracked on dashboard yet.</p>
      <Link to="/habits/new"><Button>Create your first habit</Button></Link>
    </div>
  );
```

Add `Button` import from `@/components/ui/button` at the top if not already present.

- [ ] **Step 3: Commit**
```bash
git add frontend/src/components/HabitCard.tsx frontend/src/routes/index.tsx
git commit -m "feat(dashboard): add streak/week/month stats; untrack button; empty-state CTA"
```

---

## Task 12: Backend — paginated goals.list + goals.getById

**Files:**
- Modify: `backend/src/routers/goals.ts`
- Modify: `backend/src/__tests__/routers.test.ts`

- [ ] **Step 1: Update imports in goals.ts**

```ts
import { and, eq, inArray, like, or, asc, desc, sql } from "drizzle-orm";
```

- [ ] **Step 2: Add goals.getById procedure**

```ts
getById: protectedProcedure
  .input(z.object({ id: z.number() }))
  .query(async ({ ctx, input }) => {
    const rows = await ctx.db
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
      })
      .from(goals)
      .innerJoin(habits, eq(goals.habitId, habits.id))
      .where(and(eq(goals.id, input.id), eq(habits.userId, ctx.userId)));
    if (!rows.length) throw new TRPCError({ code: "NOT_FOUND" });
    return rows[0];
  }),
```

- [ ] **Step 3: Replace goals.list with paginated version**

```ts
list: protectedProcedure
  .input(z.object({
    page: z.number().int().min(0).default(0),
    pageSize: z.number().int().min(1).max(100).default(10),
    search: z.string().max(255).optional(),
    filter: z.enum(["all", "streak", "count"]).default("all"),
    sort: z.enum(["date_asc", "title_asc", "value_desc"]).default("date_asc"),
  }).optional())
  .query(async ({ ctx, input }) => {
    const page = input?.page ?? 0;
    const pageSize = input?.pageSize ?? 10;
    const search = input?.search;
    const filter = input?.filter ?? "all";
    const sort = input?.sort ?? "date_asc";

    const conditions = and(
      eq(habits.userId, ctx.userId),
      search
        ? or(
            like(goals.title, `%${search}%`),
            like(habits.name, `%${search}%`),
          )
        : undefined,
      filter !== "all" ? eq(goals.targetType, filter as "streak" | "count") : undefined,
    );

    const orderByClause =
      sort === "title_asc" ? asc(goals.title) :
      sort === "value_desc" ? desc(goals.targetValue) :
      asc(goals.targetDate);

    const [{ total }] = await ctx.db
      .select({ total: sql<number>`count(*)` })
      .from(goals)
      .innerJoin(habits, eq(goals.habitId, habits.id))
      .where(conditions);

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
      })
      .from(goals)
      .innerJoin(habits, eq(goals.habitId, habits.id))
      .where(conditions)
      .orderBy(orderByClause)
      .limit(pageSize)
      .offset(page * pageSize);

    return { items, total: Number(total) };
  }),
```

Note: `listByHabit` and `requireOwnHabit` are unchanged.

- [ ] **Step 4: Update integration test**

In `backend/src/__tests__/routers.test.ts`, update the goals.list call:
```ts
it("creates and lists a goal", async () => {
  const { caller: c } = caller(cookie);
  const habit = await c.habits.create({ name: "Read", type: "build" });
  const goal = await c.goals.create({ habitId: habit.id, title: "30-day streak", targetType: "streak", targetValue: 30, targetDate: "2026-12-31" });
  const result = await c.goals.list();
  expect(result.items.some((g: any) => g.id === goal.id)).toBe(true);
});
```

- [ ] **Step 5: Commit**
```bash
git add backend/src/routers/goals.ts backend/src/__tests__/routers.test.ts
git commit -m "feat(goals): add getById; make list server-side paginated with search/filter/sort"
```

---

## Task 13: Frontend — habits list with server-side pagination

**Files:**
- Modify: `frontend/src/routes/habits.index.tsx`

- [ ] **Step 1: Rewrite HabitsList with server-side pagination**

Replace the full content of `frontend/src/routes/habits.index.tsx`:
```tsx
import { useState, useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { localToday } from "@/lib/today";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/habits/")({ component: () => (
  <ProtectedRoute><HabitsList /></ProtectedRoute>
) });

function HabitsList() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "build" | "break">("all");
  const [sort, setSort] = useState<"newest" | "name">("newest");
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 10;

  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(0); }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => { setPage(0); }, [filter, sort]);

  const result = trpc.habits.listAll.useQuery({
    today: localToday(),
    page,
    pageSize: PAGE_SIZE,
    search: search || undefined,
    filter,
    sort,
  });

  const items = result.data?.items ?? [];
  const total = result.data?.total ?? 0;
  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Habits</h1>
        <Link to="/habits/new"><Button size="sm">New habit</Button></Link>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input
          placeholder="Search habits…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="max-w-xs"
        />
        <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
          <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="build">Build</SelectItem>
            <SelectItem value="break">Break</SelectItem>
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(v) => setSort(v as typeof sort)}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest first</SelectItem>
            <SelectItem value="name">Name A→Z</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {result.isLoading && <p className="text-muted-foreground">Loading…</p>}
      {items.map((h) => (
        <Card key={h.id}>
          <CardContent className="flex items-center justify-between">
            <Link to="/habits/$habitId" params={{ habitId: String(h.id) }} className="font-medium hover:underline">
              {h.name} <span className="text-xs text-muted-foreground">({h.type})</span>
              {h.untrackedAt && <span className="text-xs text-muted-foreground ml-1">(untracked)</span>}
            </Link>
            <div className="text-sm text-muted-foreground">
              Streak {h.streak} · Week {h.weekly.completed}/7 · Month {h.monthly.completed}/{h.monthly.total}
            </div>
          </CardContent>
        </Card>
      ))}
      {items.length === 0 && !result.isLoading && (
        <p className="text-muted-foreground">No habits found.</p>
      )}
      {totalPages > 1 && (
        <div className="flex items-center gap-2 justify-end">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Prev</Button>
          <span className="text-sm text-muted-foreground">{page + 1}/{totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Commit**
```bash
git add frontend/src/routes/habits.index.tsx
git commit -m "feat(habits): server-side search, sort, filter, pagination on habit list"
```

---

## Task 14: Frontend — goals list with server-side pagination + edit page fix

**Files:**
- Modify: `frontend/src/routes/goals.index.tsx`
- Modify: `frontend/src/routes/goals.$goalId.edit.tsx`

### 14a — Goals list

- [ ] **Step 1: Rewrite GoalsList**

Replace the full content of `frontend/src/routes/goals.index.tsx`:
```tsx
import { useState, useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/goals/")({ component: () => (
  <ProtectedRoute><GoalsList /></ProtectedRoute>
) });

function asDate(d: unknown): string {
  return typeof d === "string" ? d.slice(0, 10) : new Date(d as string).toISOString().slice(0, 10);
}

function GoalsList() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "streak" | "count">("all");
  const [sort, setSort] = useState<"date_asc" | "title_asc" | "value_desc">("date_asc");
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 10;

  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(0); }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => { setPage(0); }, [filter, sort]);

  const result = trpc.goals.list.useQuery({
    page,
    pageSize: PAGE_SIZE,
    search: search || undefined,
    filter,
    sort,
  });

  const items = result.data?.items ?? [];
  const total = result.data?.total ?? 0;
  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Goals</h1>
        <Link to="/goals/new"><Button size="sm">New goal</Button></Link>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input
          placeholder="Search goals…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="max-w-xs"
        />
        <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
          <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="streak">Streak</SelectItem>
            <SelectItem value="count">Count</SelectItem>
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(v) => setSort(v as typeof sort)}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="date_asc">Target date ↑</SelectItem>
            <SelectItem value="title_asc">Title A→Z</SelectItem>
            <SelectItem value="value_desc">Target value ↓</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {result.isLoading && <p className="text-muted-foreground">Loading…</p>}
      {items.length === 0 && !result.isLoading && <p className="text-muted-foreground">No goals found.</p>}
      {items.map((g) => (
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
            </div>
            <Link to="/goals/$goalId/edit" params={{ goalId: String(g.id) }}>
              <Button variant="outline" size="sm">Edit</Button>
            </Link>
          </CardContent>
        </Card>
      ))}
      {totalPages > 1 && (
        <div className="flex items-center gap-2 justify-end">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Prev</Button>
          <span className="text-sm text-muted-foreground">{page + 1}/{totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
```

### 14b — Edit goal: switch from goals.list to goals.getById

- [ ] **Step 2: Update goals.$goalId.edit.tsx to use getById**

The edit page currently does `trpc.goals.list.useQuery()` then finds the goal by id. Change to:
```tsx
const goalQuery = trpc.goals.getById.useQuery({ id });
const goal = goalQuery.data;
```

Remove the `const goals = trpc.goals.list.useQuery();` line and the `.find()` call. Replace `if (!goal)` check at the bottom with `if (goalQuery.isLoading) return <p className="text-muted-foreground">Loading…</p>;` followed by `if (!goal) return <p>Not found.</p>;`.

- [ ] **Step 3: Commit**
```bash
git add frontend/src/routes/goals.index.tsx frontend/src/routes/goals.\$goalId.edit.tsx
git commit -m "feat(goals): server-side search, sort, filter, pagination; edit page uses getById"
```

---

## Task 15: Searchable habit combobox in goal creation

**Files:**
- Create: `frontend/src/components/ui/command.tsx`
- Create: `frontend/src/components/ui/popover.tsx`
- Modify: `frontend/src/routes/goals.new.tsx`

- [ ] **Step 1: Install cmdk and @radix-ui/react-popover**
```bash
cd frontend && npm install cmdk @radix-ui/react-popover 2>&1 | tail -5
```

- [ ] **Step 2: Add shadcn command component**

Run the shadcn CLI:
```bash
cd frontend && npx shadcn@latest add command popover 2>&1 | tail -10
```

If the CLI fails, manually create the files. Check `https://ui.shadcn.com/docs/components/command` for the source. The two files should export `Command`, `CommandInput`, `CommandList`, `CommandEmpty`, `CommandGroup`, `CommandItem` from `command.tsx` and `Popover`, `PopoverTrigger`, `PopoverContent` from `popover.tsx`.

- [ ] **Step 3: Add HabitCombobox to goals.new.tsx**

Add these imports at the top of `goals.new.tsx`:
```tsx
import { useState as useComboState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { ChevronsUpDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";
```

Add the `HabitCombobox` component before `NewGoal`:
```tsx
function HabitCombobox({
  habits,
  value,
  onChange,
}: {
  habits: { id: number; name: string }[];
  value: number | undefined;
  onChange: (id: number) => void;
}) {
  const [open, setOpen] = useComboState(false);
  const selected = habits.find((h) => h.id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" className="w-full justify-between font-normal">
          {selected ? selected.name : "Select a habit…"}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
        <Command>
          <CommandInput placeholder="Search habits…" />
          <CommandList>
            <CommandEmpty>No habit found.</CommandEmpty>
            <CommandGroup>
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

- [ ] **Step 4: Replace the Select in NewGoal with HabitCombobox**

In the `NewGoal` JSX, replace:
```tsx
<FormItem>
  <FormLabel>Habit</FormLabel>
  <Select value={habitId ? String(habitId) : ""} onValueChange={(v) => setHabitId(Number(v))}>
    <FormControl>
      <SelectTrigger><SelectValue placeholder="Select a habit" /></SelectTrigger>
    </FormControl>
    <SelectContent>
      {habits.data?.map((h) => (
        <SelectItem key={h.id} value={String(h.id)}>{h.name}</SelectItem>
      ))}
    </SelectContent>
  </Select>
  {!habitId && <p className="text-xs text-muted-foreground mt-1">Required</p>}
</FormItem>
```
with:
```tsx
<FormItem>
  <FormLabel>Habit</FormLabel>
  <HabitCombobox
    habits={habits.data ?? []}
    value={habitId}
    onChange={setHabitId}
  />
  {!habitId && <p className="text-xs text-muted-foreground mt-1">Required</p>}
</FormItem>
```

Remove the now-unused `Select`, `SelectContent`, `SelectItem`, `SelectTrigger`, `SelectValue` imports from `goals.new.tsx` (unless used elsewhere in that file — check the targetType Select which still uses them).

- [ ] **Step 5: Commit**
```bash
git add frontend/src/routes/goals.new.tsx frontend/src/components/ui/command.tsx frontend/src/components/ui/popover.tsx frontend/package.json frontend/package-lock.json
git commit -m "feat(goals.new): replace plain select with searchable habit combobox"
```

---

## Self-Review

**Spec coverage:**
- ✅ 1. Login autofill → Task 1
- ✅ 2. Remove "Currently" → Task 2
- ✅ 3. Edit habit route → Task 3
- ✅ 4. Edit goal period start → Task 4
- ✅ 5. Period start validation → Task 4
- ✅ 6. Missed calculation → Task 5
- ✅ 7. Break+count / streak impossibility status → Task 6
- ✅ 8. Period start in goal card → Task 7a (GoalProgress component)
- ✅ 9. Break stats flipped + active/past toggle → Task 7b
- ✅ 10. Dashboard stats → Task 11a
- ✅ 11. Untrack/retrack → Tasks 9, 10, 11
- ✅ 12. Dashboard CTA → Task 11b
- ✅ 13. Habitat list server-side pagination → Tasks 10, 13
- ✅ 14. Goal list server-side pagination → Tasks 12, 14
- ✅ 15. Searchable habit select → Task 15
- ✅ 16. Timezone awareness → Task 8

**Type consistency check:**
- `GoalProgressResult.status: GoalStatus` — introduced Task 6, consumed Task 7a `GoalProgress` props, Task 7b habit detail. Consistent.
- `habits.listAll` — added Task 10, consumed Task 13. Consistent.
- `habits.list` input `{ today }` — added Task 8b, used from `index.tsx` Task 8b step 5. Consistent.
- `habits.getById` input `{ id, today }` — added Task 8b, used in Task 7b habit detail. Consistent.
- `goals.getById` — added Task 12, consumed Task 14b edit page. Consistent.
- `goals.list` returns `{ items, total }` — Task 12, consumed Task 14a goals list. Consistent.
- `untrackedAt` in schema — Task 9, used in habits router Task 10, HabitCard Task 11a, detail page Task 7b. Consistent.
- `HabitCard` Props — `weekly` and `monthly` added Task 11a; `habits.list` already returns those fields. Consistent.

**Dependency order check:** Task 7b depends on Task 8 (`localToday`), Task 9 (`untrackedAt` schema), and Task 10 (`habits.retrack` + full `getById` logic). Implement Tasks 8–10 before executing Task 7b Step 2. Tasks 1–7a and 7b Step 1 (GoalProgress component) have no such dependency.

**Placeholder scan:** No TBDs or vague steps found. All code blocks are complete.
