# UX Improvements & Code Quality Design

## Goals list — filter + sort

The goals list page gets two labeled filter controls and bi-directional sort.

**Filters:**

| Label | Options |
|---|---|
| Status | All · Active · Upcoming · Past |
| Type | All · Streak · Count |

- **Active**: not resolved (`achievedAt` null, `status !== "failed"`), `targetDate >= today`, and for count goals `periodStart <= today`.
- **Upcoming**: count goals with `periodStart > today` (committed but period not started).
- **Past**: `achievedAt` set, `status === "failed"`, or `targetDate < today`.

Status filtering is computed server-side. The `goals.list` procedure adds a `status` param (`"active" | "upcoming" | "past" | "all"`). The existing `filter` param (streak/count) is renamed to `type` for clarity and given a visible label.

**Sort — bi-directional:**

Current sort options (`date_asc`, `title_asc`, `value_desc`) are replaced with a field + direction model. The UI shows the sort field as a labeled control; clicking the active sort field toggles direction. Backend receives `sortBy: "date" | "title" | "value"` and `sortDir: "asc" | "desc"`.

The same bi-directional sort applies to the habits list page. The existing unlabeled filter (build/break) and sort (newest/name) controls get visible labels matching the goals pattern. Sort becomes bi-directional: clicking the active field toggles direction. Backend receives `sortBy: "newest" | "name"` and `sortDir: "asc" | "desc"`.

## Habit detail — active goals only

The goals section on the habit detail page shows only **active** goals (same definition as above). The "Show all / Hide past" toggle is removed entirely. A read-only line "View all goals →" links to the goals list filtered to this habit (not implemented as a URL filter yet — just navigates to `/goals`).

This eliminates the need for pagination on the detail page.

## Edit goal — show associated habit

The `goals/$goalId/edit` page displays the associated habit name as a read-only field above the editable fields. The `goals.getById` response already includes `habit.name` from a JOIN; it just needs to be surfaced in the UI.

## Destructive action confirmations

Add `AlertDialog` confirmation before:
- **Archive habit** — triggered from the habit edit page. Dialog: "Archive habit?" / "This habit will be removed from your dashboard. Your history is preserved." / Cancel · Archive.
- **Delete goal** — triggered from the goal edit page. Dialog: "Delete goal?" / "This cannot be undone." / Cancel · Delete.

Untrack is reversible (Track button exists on the detail page) so no confirmation needed.

## Code quality — `any` removal

Replace `any` in backend routers with Drizzle's inferred types:
- `ctx: any` → use tRPC's context type (`TRPCContext` from `trpc.ts`)
- `.map(async (h: any) =>` → `Habit` (from `schema.ts`)
- `.map(async (g: any) =>` → `Goal` (from `schema.ts`)
- `loadLogDates(db: any, ...)` → `typeof ctx.db` extracted from tRPC context

Frontend `any` casts in `habits.$habitId.tsx` (goal filter callbacks) are replaced with types inferred from `RouterOutput`.

## API rename

| Before | After | Semantic |
|---|---|---|
| `habits.list` | `habits.listTracked` | Simple array of tracked (non-untracked) habits — used by dashboard and goal form selector |
| `habits.listAll` | `habits.list` | Paginated, search/filter/sort, all non-archived habits — used by habits management page |

`listTracked` directly mirrors the `untrackedAt` column and avoids confusion with "active" (a term used in the goals context). Both backend procedures and all frontend call sites (queries, invalidations) are updated together.
