# Clean Streak + Goals Fixes Design

## Goal

Fix three bugs and one enhancement across the streak calculation, goal display, and goals list:

1. `cleanStreak` capped by `createdAt` — shows artificially low values (e.g. max 2 for a new habit)
2. Break-habit streak goals disappear from active list — caused by bug 1 marking them "failed"
3. Failed goals with future deadline hidden from habit detail — should remain visible
4. Goals list shows no progress or achieved date — needs live progress and achieved-at display

Plus one data integrity fix: `achievedAt` short-circuit prevents retroactive log corrections from un-achieving a goal.

---

## Stats Layer (`backend/src/lib/stats.ts`)

### `cleanStreak` — new signature

Old: `cleanStreak(relapseDates: string[], today: string, createdAt: string): number`

New: `cleanStreak(lastRelapseDate: string | null, today: string): number | null`

- If `lastRelapseDate` is `null` (no relapses ever logged): return `null` — signals "never relapsed", not a count.
- Otherwise: `return daysAvailable(addDays(lastRelapseDate, 1), today)` — days since the morning after the last relapse, inclusive of today. O(1), no loop.

The `createdAt` bound is removed entirely. The streak is not bounded by habit age — only by relapses.

### `goalProgress` — break+streak case

`goalProgress` keeps `logDates: string[]` as its interface (preserves test compatibility). For break+streak goals it internally derives the last relapse date:

```
lastRelapse = logDates.length > 0 ? logDates.slice().sort().at(-1) : null  // YYYY-MM-DD is lexicographically sortable
current = cleanStreak(lastRelapse, today) ?? daysAvailable(goal.periodStart ?? today, today)
neverRelapsed = lastRelapse === null
```

The `??` fallback covers the `null` (never-relapsed) case: count days from `periodStart` to today as the progress value. If no `periodStart`, count from today (= 1 day, on_track for any reasonable target).

### `GoalProgressResult.neverRelapsed` — new field

Add `neverRelapsed: boolean` to `GoalProgressResult`. Set to `true` only when `habitType === "break"`, `targetType === "streak"`, and `cleanStreak` returned `null` (no relapses ever). False in all other cases.

The frontend uses this flag to show `"No relapses"` instead of `"current/target"` in both the habit detail goals section and the goals list.

---

## `habits.ts` — `computeStreak` and `achievedAt`

### `computeStreak` signature change

Old: `computeStreak(type, logs, createdAt, t)`

New: `computeStreak(type, logs, t)`

For break habits: derives `lastRelapseDate = logs.length > 0 ? logs.slice().sort().at(-1) : null`, passes to `cleanStreak`. No extra DB query — `logs` is already loaded for rates and `loggedToday`.

`createdAt` computation removed from `listTracked` and `list` maps (no longer needed there). Kept in `getById` only where it is still used for `effectivePeriodStart`.

Return type: `number | null` (null only for break habits with no relapses).

### `achievedAt` bidirectional sync in `getById`

Remove the short-circuit:
```
// REMOVED:
if (g.achievedAt) {
  return locked progress;
}
```

Progress is always computed live. After computing `finalProgress`:

- `finalProgress.achieved && !g.achievedAt` → `UPDATE goals SET achieved_at = NOW()`
- `!finalProgress.achieved && g.achievedAt` → `UPDATE goals SET achieved_at = NULL`
- Otherwise → no write

Writes only fire when status changes, which is rare in practice.

### Active goals filter

Remove `g.progress.status === "failed"` from the filter entirely. Goals are hidden only when their deadline has passed (`td < today`) or their period hasn't started yet (count goals with future `periodStart`). A goal marked "failed" (impossibility detected) but with a future deadline remains visible with its "Failed ✗" badge so the user can see why.

---

## `goals.ts` — `goals.list` progress

### What changes

`goals.list` adds live progress computation for each returned item. No `achievedAt` short-circuit (same rationale as `getById`). No `achievedAt` mutation — `goals.list` is read-only; sync is `getById`'s responsibility.

### Data loading per item

`effectivePeriodStart` is computed the same way as in `getById`: `(targetType === "streak" && habitType === "break") ? (ps ?? habitCreatedAt) : ps`.

Two loading cases:

**Break+streak goals:** Query `SELECT MAX(logged_date) FROM habit_logs WHERE habit_id = ?` → `lastRelapse`. Pass `lastRelapse ? [lastRelapse] : []` as `logDates` to `goalProgress`. O(1) regardless of history length — the only performance optimization in this spec.

**All other goals (count, build+streak):** Query `SELECT logged_date FROM habit_logs WHERE habit_id = ? AND logged_date >= ? AND logged_date <= ?` bounded to `[effectivePeriodStart, targetDate]`. Covers the exact window the goal needs.

`effectiveToday` uses the same finalization logic as `getById`: `today > targetDate ? targetDate : today`. The `on_track → failed` override at the deadline also applies.

### Added to select

`habitType: habits.type` and `habitCreatedAt: habits.createdAt` — needed for `effectivePeriodStart` and `goalProgress`.

### `today` parameter

`goals.list` already accepts optional `today`. The frontend must pass `localToday()` to ensure progress is computed against the user's local date, consistent with `habits.getById`.

### Returned shape

Each item gains a `progress: GoalProgressResult` field (including the new `display` string).

---

## Frontend

### `streak: number | null`

All places that read `streak` from a break habit must handle `null`:

- **`HabitCard`** — `streak: number | null` in Props. When `null` and break type: render `"No relapses"` in place of `"N days clean"`.
- **`HabitDetailView`** — Streak stat: `value = null ? "—"`, `sub = "never relapsed"`.

### Active goals — failed badge now visible

No change needed to the filter logic in `useHabitDetail` — removing the `failed` filter on the frontend is all that's needed (backend always returns goals; frontend just stops hiding them).

### Goals list

- Import and pass `localToday()` to `trpc.goals.list.useQuery`.
- Each goal card:
  - `progress.achieved && achievedAt` → show `"Achieved · {asDate(achievedAt)}"`.
  - `progress.neverRelapsed` → show `"No relapses"`.
  - Otherwise → show `"${progress.current}/${progress.target}"`.

---

## Shared `resolveGoalProgress` Helper (`backend/src/lib/goalCompute.ts`)

The goal-progress computation sequence — date conversion, `effectivePeriodStart`, finalization, `goalProgress` call, `on_track → failed` override — is identical in `habits.ts:getById` and `goals.ts:goals.list`. Extract it to a new file so both routers call the same code.

```typescript
// backend/src/lib/goalCompute.ts
export function resolveGoalProgress(
  goal: { targetType, targetValue, periodStart: Date | string | null, targetDate: Date | string },
  habitType: "build" | "break",
  habitCreatedAt: Date | string,
  logDates: string[],
  today: string,
): GoalProgressResult
```

Internally handles: date-string conversion, `effectivePeriodStart = (streak+break) ? ps ?? createdAt : ps`, finalization (`effectiveToday = today > td ? td : today`), `goalProgress` call, and `finalStatus` override.

`getById` passes the already-loaded `logs` array for all goal types. `goals.list` is responsible for loading the right bounded data before calling this helper.

---

## Habit Filter in Goals List

### Backend

Add optional `habitId?: number` to the `goals.list` input schema. When present, add `eq(goals.habitId, habitId)` to the query conditions.

### Frontend — `HabitCombobox` extraction

`HabitCombobox` is currently inlined in `goals.new.tsx`. Extract it to `frontend/src/components/HabitCombobox.tsx` with a small signature update:

```typescript
// Old (goals.new.tsx inline):
onChange: (id: number) => void

// New (shared component):
onChange: (id: number | undefined) => void
clearable?: boolean  // when true, shows "All habits" item that calls onChange(undefined)
```

`goals.new.tsx` continues to work (its `setHabitId` already accepts `undefined`). `goals.index.tsx` uses `clearable` to allow deselecting.

### Frontend — goals list filter

Load all non-archived habits (including untracked) using `habits.list({ today: localToday(), pageSize: 200, page: 0, sortBy: "name", sortDir: "asc" })`. Pass `.data?.items ?? []` to `HabitCombobox`. When a habit is selected, pass `habitId` to the `goals.list` query and reset `page` to 0.

---

## What's Out of Scope

- **Build streak query bounding** — left as-is. Build habits load all log dates. Realistic volumes (daily logs × habit age) are acceptable for a personal tracker.
- **N+1 query batching for log loading** — not addressed in this spec.
- **`logDates` pagination for the calendar** — current approach (all dates, instant month navigation) is fine at this data scale.
- **Compute-and-save denormalization** — deferred due to write-path complexity, especially with retroactive log corrections.
