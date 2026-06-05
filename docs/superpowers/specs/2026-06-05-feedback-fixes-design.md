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
| otherwise | **on_track** |

The `goalProgress` function signature gains `today` as an explicit param (it already receives it). No caller change needed.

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

### 9. Habit detail: "days clean" stat interpretation

**Current interpretation (and likely the bug):** For break habits, the weekly and monthly
stats on the detail page show *relapses completed* (`h.weekly.completed`) and label the
`missed` count as "missed". But for a break habit, "completed" means you *relapsed* — the
opposite of what the user wants to see.

**Fix:** On the detail page, for break habits, flip the display:
- `"This week"` → `${7 - h.weekly.completed}/7` (days clean this week)
- sub-label → `${h.weekly.completed} relapsed`
- `"This month"` → `${h.monthly.total - h.monthly.completed}/${h.monthly.total}`
- sub-label → `${h.monthly.completed} relapsed`

The `streak` / `cleanStreak` scalar value itself remains as-is (it is correct).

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

## Out of scope

- Timezone-aware "today" detection (would require shipping user timezone to the backend; all
  current code uses UTC, which is consistent even if off by up to ±12 h).
- Pagination on the backend (list sizes are small).
- Goal edit: changing `targetType` (streak ↔ count) — too risky without migrations for
  existing data.
