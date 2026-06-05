# Feedback Fixes — Design Spec

> Items ordered by similarity so related commits land together.

---

## Group 1 — Form / UI text cleanup

### 1. Remove login autofill

**Current:** `login.tsx` has `defaultValues: { email: "demo@example.com", password: "password123" }`.  
**Fix:** Remove `defaultValues` entirely so the fields start empty (no browser-level autocomplete
attribute change needed — the browser handles that from `type="email"` / `type="password"`).  
**Also:** Add a one-line "Demo credentials" note to `README.md` so the demo values aren't lost.

---

### 2. Remove "Currently" label from New Habit

**Current:** Below the Build / Break button group there is a `<p>` that reads  
`Currently: <Badge>build</Badge>`.  
**Fix:** Remove that paragraph entirely. The button group already shows the active state through
`variant="default"` vs `variant="outline"`, so the redundant label is noise.

---

## Group 2 — Edit-form bugs

### 3. Fix Edit Habit route (TanStack Router nesting)

**Root cause:** TanStack Router file-based routing treats `habits.$habitId.edit.tsx` as a *child*
of `habits.$habitId.tsx`. Because the detail component has no `<Outlet />`, navigating to
`/habits/$habitId/edit` silently renders the detail page instead of the edit form.

**Fix:** Rename `habits.$habitId.edit.tsx` → `habits.$habitId_.edit.tsx` (trailing underscore
after `$habitId`). The underscore escapes the parent layout, making the edit route a sibling
that renders its own component independently.  
No logic changes — only the file name changes.

---

### 4. Add period start to Edit Goal form

**Current:** `goals.$goalId.edit.tsx` only exposes `title`, `targetValue`, and `targetDate`.  
**Fix:** When the goal's `targetType === "count"`, render a `periodStart` date input (same as in
`goals.new.tsx`). Pre-fill it from the existing goal data. Include it in the `update` mutation
payload.  
The backend `goals.update` already accepts `periodStart`, so no backend change needed here.

---

### 5. Validate period start ≤ target date

**Current:** No validation prevents `periodStart > targetDate`.  
**Fix (frontend):** In both `goals.new.tsx` and `goals.$goalId.edit.tsx`, add a Zod `.refine()`
on the `count` variant of the schema:

```ts
.refine(
  (data) => !data.periodStart || data.periodStart <= data.targetDate,
  { message: "Period start must be on or before target date", path: ["periodStart"] }
)
```

**Fix (backend):** In `goals.create` and `goals.update`, after validation:

```ts
if (input.periodStart && input.targetDate && input.periodStart > input.targetDate)
  throw new TRPCError({ code: "BAD_REQUEST", message: "Period start must be on or before target date" });
```

---

## Group 3 — Backend calculation bugs

### 6. Fix missed count (exclude future days)

**Current:** `weeklyRate` and `monthlyRate` compute `missed = total - completed`, counting
future days that haven't happened yet as "missed".

**Fix `weeklyRate`:**  
`missed = days from week start to today (inclusive, max 7) − completed`

```ts
const cappedEnd = today <= end ? today : end;
// daysBetween is just the difference in calendar days + 1
const daysElapsed = (
  new Date(`${cappedEnd}T00:00:00Z`).getTime() -
  new Date(`${start}T00:00:00Z`).getTime()
) / 86_400_000 + 1;
const missed = daysElapsed - completed;
return { completed, total: 7, missed };
```

**Fix `monthlyRate`:**  
`missed = dayOfMonth (1-indexed, = today's date number) − completed`

```ts
const dayOfMonth = Number(today.slice(8, 10));
const missed = dayOfMonth - completed;
return { completed, total: daysInMonth, missed };
```

`total` stays at 7 / daysInMonth so the progress fraction (`completed/total`) still shows the
full-period target.

---

### 7. Fix goal status: on-track vs fail for all goal types

**`GoalProgressResult` interface change** (add `status` field, keep `achieved` for compat):

```ts
export type GoalStatus = "on_track" | "achieved" | "failed";

export interface GoalProgressResult {
  current: number;
  target: number;
  achieved: boolean;   // true when status === "achieved"
  status: GoalStatus;
}
```

Add a helper to `stats.ts`:
```ts
/** Inclusive calendar days between two YYYY-MM-DD strings (min 0). */
export function daysAvailable(today: string, targetDate: string): number {
  const diff = (new Date(`${targetDate}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 86_400_000;
  return Math.max(0, Math.floor(diff) + 1); // +1 to include today
}
```

**Break + count:**

| Condition | Status |
|-----------|--------|
| `count > targetValue` | **failed** (exceeded allowed relapses) |
| `today >= targetDate AND count <= targetValue` | **achieved** (made it to deadline) |
| `today < targetDate AND count <= targetValue` | **on_track** |

**All streak goals (build or break):**

| Condition | Status |
|-----------|--------|
| `currentStreak >= targetValue` | **achieved** |
| `daysAvailable(today, targetDate) < (targetValue - currentStreak)` | **failed** (mathematically impossible to reach target in time) |
| otherwise | **on_track** |

For example: streak goal of 30 days, currentStreak = 5, targetDate is 10 days away → need 25 more consecutive days but only 10 remain → **failed**.

**Build + count:**

| Condition | Status |
|-----------|--------|
| `count >= targetValue` | **achieved** |
| `today >= targetDate AND count < targetValue` | **failed** (deadline passed without reaching target) |
| `(targetValue - count) > daysAvailable(today, targetDate)` | **failed** (impossible to log enough by deadline) |
| otherwise | **on_track** |

Example: need 20 more completions, only 5 days left → impossible → **failed**.  
Note: break+count has no equivalent impossibility check — you can always choose not to relapse.

The `goalProgress` function signature gains `today` as an explicit param (it already receives it). No caller change needed.

**achievedAt locking + effectiveToday — all goal types:**

Two problems to solve:

1. **Streak goals break after achievement.** If a 30-day streak goal is achieved on June 1 but the streak breaks on June 2, tomorrow's recalculation shows `on_track` — the achievement is gone. Fix: lazily set `achievedAt` the first time `goalProgress` returns `achieved`. On all future reads, short-circuit immediately if `g.achievedAt IS NOT NULL`.

2. **Past failed goals keep recalculating against today.** A streak goal past its `targetDate` would compute `buildStreak(logs, today)` which uses today's streak — meaningless for a goal that ended months ago. Fix: use `effectiveToday = min(today, targetDate)` so past goals are always evaluated as if it's still their deadline.

**effectiveToday edge case (streak only):** when `effectiveToday = targetDate` and `streak = target − 1`, `daysAvailable(targetDate, targetDate) = 1` and `needed = 1`, so `1 < 1 = false` — the check falls through to `on_track` even though the goal period is over. Fix: in the backend, after calling `goalProgress`, if `finalized = true` (i.e. `today > targetDate`) and result is still `on_track`, override to `failed`. Count goals are not affected — they always resolve to `achieved` or `failed` when `effectiveToday = targetDate` via the deadline check.

**Implementation in `habits.getById` (per goal row):**
```ts
const td = asDate(g.targetDate);
const ps = g.periodStart ? asDate(g.periodStart) : null;

// Short-circuit: already locked as achieved
if (g.achievedAt) {
  return { ...g, progress: { current: g.targetValue, target: g.targetValue, achieved: true, status: "achieved" as const } };
}

const finalized = t > td;                        // today is strictly past the deadline
const effectiveToday = finalized ? td : t;       // for past goals, snapshot at targetDate

const progress = goalProgress(
  { targetType: g.targetType, targetValue: g.targetValue, periodStart: ps, targetDate: td },
  habit.type, logs, effectiveToday,
);

// Override on_track to failed for finalized goals (streak edge case)
const finalStatus = finalized && progress.status === "on_track" ? "failed" : progress.status;
const finalProgress = { ...progress, status: finalStatus, achieved: finalStatus === "achieved" };

// Lazily lock achievedAt (fires at most once per goal, idempotent)
if (finalProgress.achieved) {
  await ctx.db.update(goals).set({ achievedAt: new Date() }).where(eq(goals.id, g.id));
}

return { ...g, progress: finalProgress };
```

`goalProgress` itself is unchanged — the override logic lives entirely in the backend handler.

**Frontend GoalProgress component** should render:
- `"on_track"` → progress bar (existing style)
- `"achieved"` → green "Done ✓" badge (existing)
- `"failed"` → red "Failed ✗" badge, red progress bar

---

## Group 4 — Goal display improvements

### 8. Show period start in goal card and goal list

**GoalProgress component** (`components/GoalProgress.tsx`):  
Add an optional `periodStart?: string` prop. When present, display it below the target date:
```
Period: {periodStart} → {targetDate}
```
instead of just `by {targetDate}`.

**Goals list** (`routes/goals.index.tsx`):  
Add `periodStart` to the summary line in each card:
```
{habitName} · {targetType} {targetValue} · period {asDate(g.periodStart)} → {asDate(g.targetDate)}
```
Only show the period prefix when `g.periodStart` is not null.

---

### 9. Habit detail: stats display, goal filtering, and code structure

**Stats display for break habits (days clean):**

For break habits, the weekly and monthly stats currently show *relapses* as "completed". Flip the display:
- `"This week"` → `${7 - h.weekly.completed}/7` (days clean this week)
- sub-label → `${h.weekly.completed} relapsed`
- `"This month"` → `${h.monthly.total - h.monthly.completed}/${h.monthly.total}`
- sub-label → `${h.monthly.completed} relapsed`

The `streak` / `cleanStreak` scalar value remains correct as-is.

**Active goals filter in habit detail:**

Show only "relevant" goals by default — goals whose tracking period is currently active:
- `periodStart <= today <= targetDate` (count goals)
- `today <= targetDate` (streak goals — they have no period start)
- `achievedAt IS NULL` AND `status !== "failed"` (not already done or failed)

Goals outside this window (period hasn't started, deadline passed, already achieved/failed) go into the "past/inactive" bucket shown via the existing toggle button.

Rename the toggle from "Show past (N)" to **"Show all (N)"** since the bucket includes future-starting goals too.

**Code structure — separate logic from UI:**

The habit detail component is complex enough to warrant splitting into a logic hook and a pure UI component, following the pattern used in `goals.new.tsx` and `HabitCalendar.tsx`:

```
// Logic
function useHabitDetail(habitId: number) { ... returns all state, mutations, derived values }

// UI
function HabitDetailView(props: ReturnType<typeof useHabitDetail>) { ... pure JSX }

// Route component
function HabitDetail() {
  const state = useHabitDetail(id);
  if (state.isLoading) return <p>Loading…</p>;
  return <HabitDetailView {...state} />;
}
```

---

## Group 5 — Dashboard improvements

### 10. Dashboard: add stats to HabitCard

**Current:** `HabitCard` shows name, badge, streak, and the toggle button.  
**Fix:** Add a second row of stats matching the habits list view:
```
{streak} day streak · {weekly.completed}/7 this week · {monthly.completed}/{monthly.total} this month
```

This requires passing `weekly` and `monthly` into `HabitCard` (add to `Props`). The dashboard
query (`trpc.habits.list`) already returns these fields.

---

### 11. Untrack / retrack a habit

**Concept:** "Untrack" removes a habit from the dashboard without archiving it. The habit
remains in the habits list and detail page. "Retrack" puts it back on the dashboard.

This is distinct from "Archive" (permanent removal from all views).

**Schema change:** Add `untrackedAt timestamp` (nullable) to the `habits` table.

**Migration SQL** (new file `drizzle/0001_untrack.sql`):

```sql
ALTER TABLE `habits` ADD COLUMN `untrackedAt` timestamp NULL;
```

**Backend changes:**
- `habits.list` query: filter by `isNull(habits.untrackedAt)` for the dashboard endpoint.  
  Add a separate `habits.listAll` (or add a `{ includeUntracked: true }` param) for the habits
  list page, which shows all non-archived habits regardless of tracked state.
- Add `habits.untrack` mutation: sets `untrackedAt = new Date()`.
- Add `habits.retrack` mutation: sets `untrackedAt = null`.

**Frontend changes:**
- `HabitCard` (dashboard): add a small "Untrack" button (ghost/outline, small).  
  On click → `habits.untrack` mutation → invalidate `habits.list`.
- `habits.$habitId.tsx` (detail): when `h.untrackedAt` is non-null, show a "Track" button  
  next to Edit. On click → `habits.retrack` → invalidate `habits.getById` and `habits.list`.
- `habits.index.tsx` (list): update query to use `listAll` (shows both tracked and untracked,
  with a muted visual indicator for untracked ones).

---

### 12. Dashboard: empty state CTA

**Current:** `"No habits yet. Create one under Habits."` — plain text, no link.  
**Fix:** Replace with:
```tsx
<p>No habits yet.</p>
<Link to="/habits/new"><Button>Create your first habit</Button></Link>
```

Also show this CTA when **all** habits are untracked (i.e. the list query returns empty after
filtering by `untrackedAt IS NULL`), in addition to the zero-habits case.

---

## Group 6 — List search / sort / filter / pagination

### 13. Habit list: search, sort, filter, pagination

All filtering/sorting/pagination is **client-side** (the list is small enough).

**Controls (above the list):**
| Control | Options |
|---------|---------|
| Search | Text input, filters by `habit.name` (case-insensitive) |
| Filter | "All" / "Build" / "Break" (default: All) |
| Sort | "Newest first" (default, by `createdAt` desc) / "Name A→Z" / "Streak ↓" / "Week ↓" / "Month ↓" |
| Pagination | 10 per page, prev/next buttons |

Default sort: **Newest first** (by `createdAt` descending).

---

### 14. Goal list: search, sort, filter, pagination

All filtering/sorting/pagination is **client-side**.

**Controls:**
| Control | Options |
|---------|---------|
| Search | Text input, filters by `goal.title` or habit name (case-insensitive) |
| Filter | "All" / "Streak" / "Count" (by targetType) |
| Sort | "Target date ↑" (default) / "Title A→Z" / "Target value ↓" |
| Pagination | 10 per page |

Default sort: **Target date ascending**.

---

### 15. Goal creation: searchable habit select

**Current:** A plain `<Select>` with all habits listed.  
**Fix:** Replace with a **Combobox** pattern (Radix Popover + Command from shadcn/ui):
- Trigger shows the selected habit name (or "Select a habit…" placeholder)
- Clicking opens a popover with a text input that filters habits by name
- Items list updates as the user types
- Selecting an item closes the popover and sets `habitId`

Components to install / use: `@/components/ui/command` and `@/components/ui/popover`
(both are shadcn/ui components).

---

## Group 7 — Timezone awareness

### 16. Client-supplied local date for all "today" calculations

**Problem:** All backend procedures call `new Date().toISOString().slice(0, 10)` which returns
the UTC date. For a user in UTC+8 at 11 PM, UTC date is already the next day — streak resets,
weekly/monthly counters flip, and "today" on the calendar is wrong. Daily tracking is the core
of the app, so this must be fixed.

**Approach — client passes local today:**  
No timezone stored in DB. The client knows its local date. All procedures that need "today"
accept an optional `today` string (YYYY-MM-DD) from the client. The backend uses it; the UTC
`today()` helper becomes a fallback only (never used in practice from authenticated clients).

**Frontend — localToday utility:**  
Create `frontend/src/lib/today.ts`:
```ts
/** Returns the current local date as YYYY-MM-DD (e.g. "2026-06-06"). */
export function localToday(): string {
  return new Intl.DateTimeFormat("en-CA").format(new Date());
}
```
`en-CA` locale always formats as YYYY-MM-DD regardless of system locale.

**All UTC usages to replace (frontend):**
| Location | Current | Replace with |
|----------|---------|--------------|
| `routes/index.tsx` `todayStr()` | `new Date().toISOString().slice(0,10)` | `localToday()` |
| `components/HabitCalendar.tsx` `todayStr` | `ymd(new Date())` where `ymd` uses `.toISOString()` | `localToday()` |
| `components/HabitCard.tsx` receives `today` from parent | parent already changed above | no change needed |

**Backend — add `today` input param to affected procedures:**

`habits.list`:
```ts
list: protectedProcedure
  .input(z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).optional())
  .query(async ({ ctx, input }) => {
    const t = input?.today ?? today();
    // ... rest unchanged, replace all `today()` calls with `t`
  })
```

`habits.getById`:
```ts
getById: protectedProcedure
  .input(z.object({ id: z.number(), today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }))
  .query(async ({ ctx, input }) => {
    const t = input.today ?? today();
    // ... rest unchanged
  })
```

**Frontend — pass localToday() to queries:**
```ts
const habits = trpc.habits.list.useQuery({ today: localToday() });
const habit = trpc.habits.getById.useQuery({ id, today: localToday() });
```

**HabitCalendar toggle:** the `toggle` mutation already receives `date` from the client click
(the cell's date string), so it is already timezone-correct. No change needed.

**`habitLogs.toggle`:** already receives `date` from the client. No change needed.

---

## Group 6 (revised) — Server-side search / sort / filter / pagination

Both habit and goal list pages use server-side pagination for consistency and scalability.
The dashboard (`habits.list`) stays unpaginated — it shows only tracked habits and is bounded.

### 13. habits.listAll — paginated endpoint

**New tRPC input:**
```ts
z.object({
  today:    z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  page:     z.number().int().min(0).default(0),
  pageSize: z.number().int().min(1).max(100).default(10),
  search:   z.string().max(255).optional(),
  filter:   z.enum(["all", "build", "break"]).default("all"),
  sort:     z.enum(["newest", "name"]).default("newest"),
})
```

**Return type:** `{ items: HabitWithStats[], total: number }`

**Backend logic (in `habits.ts`):**
1. Build a WHERE clause: `userId = :uid AND archivedAt IS NULL`
   - If `search`: add `AND name LIKE '%:search%'`
   - If `filter !== "all"`: add `AND type = :filter`
2. Run a `COUNT(*)` query with those conditions → `total`
3. Run the SELECT with ORDER BY, LIMIT, OFFSET:
   - `sort === "newest"` → `ORDER BY created_at DESC`
   - `sort === "name"` → `ORDER BY name ASC`
   - `LIMIT pageSize OFFSET page * pageSize`
4. For each row, compute streak/weekly/monthly (same as current `list`) using `input.today`

**Habit list sort options (limited to DB-sortable fields):**
| Option | SQL |
|--------|-----|
| Newest first (default) | `ORDER BY created_at DESC` |
| Name A→Z | `ORDER BY name ASC` |

Streak/week/month sort is dropped — those require aggregating all log dates and are out of
scope for this iteration.

**Frontend `habits.index.tsx` changes:**
- Replace `trpc.habits.listAll.useQuery()` with `trpc.habits.listAll.useQuery({ today, page, pageSize, search, filter, sort })`
- Derive `today` from `localToday()`
- On search change: debounce 300 ms, reset page to 0
- Show total count and pagination controls using `data.total`

---

### 14. goals.list — paginated endpoint

**Updated tRPC input:**
```ts
z.object({
  page:     z.number().int().min(0).default(0),
  pageSize: z.number().int().min(1).max(100).default(10),
  search:   z.string().max(255).optional(),
  filter:   z.enum(["all", "streak", "count"]).default("all"),
  sort:     z.enum(["date_asc", "title_asc", "value_desc"]).default("date_asc"),
})
```

**Return type:** `{ items: Goal[], total: number }`

**Backend logic (in `goals.ts`):**
1. Join `goals` with `habits` on `goals.habit_id = habits.id`
2. WHERE: `habits.user_id = :uid`
   - If `search`: add `AND (goals.title LIKE '%:search%' OR habits.name LIKE '%:search%')`
   - If `filter !== "all"`: add `AND goals.target_type = :filter`
3. Run a `COUNT(*)` → `total`
4. Run SELECT goals.* with:
   - `sort === "date_asc"` → `ORDER BY goals.target_date ASC`
   - `sort === "title_asc"` → `ORDER BY goals.title ASC`
   - `sort === "value_desc"` → `ORDER BY goals.target_value DESC`
   - `LIMIT pageSize OFFSET page * pageSize`

**Frontend `goals.index.tsx` changes:**
- Replace `trpc.goals.list.useQuery()` with paginated version
- On search change: debounce 300 ms, reset page to 0
- Show total and pagination controls

---

## Out of scope

- Storing user timezone preference (not needed — client passes local date).
- Goal edit: changing `targetType` (streak ↔ count) — too risky without migrations for
  existing data.
