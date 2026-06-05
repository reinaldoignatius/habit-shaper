# UX Improvements & Code Quality Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add status filter to goals list, labeled bi-directional sort to both lists, active-only goals on habit detail, destructive confirmations, and fix all `any` types.

**Architecture:** Backend procedure renames + new `status`/`sortBy`/`sortDir` params land first; frontend call sites update in lockstep; UI changes follow. All backend changes have test coverage; frontend changes are verified by running the dev server.

**Tech Stack:** tRPC v11 · Drizzle ORM (MySQL2) · React 19 · TanStack Router · shadcn/ui · Vitest (backend tests only)

---

### Task 1: Backend — rename `habits.list` → `listTracked` and `habits.listAll` → `list`

**Files:**
- Modify: `backend/src/routers/habits.ts`
- Modify: `backend/src/__tests__/routers.test.ts`

The dashboard and goal-selector only need tracked (non-untracked) habits. `listTracked` names that contract explicitly. The management page endpoint becomes the primary `list`.

- [ ] **Step 1: In `habits.ts`, rename the procedure keys**

In `backend/src/routers/habits.ts`, rename `list:` to `listTracked:` and `listAll:` to `list:`. The bodies are unchanged.

```ts
export const habitsRouter = router({
  listTracked: protectedProcedure   // was: list
    .input(z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }))
    .query(async ({ ctx, input }) => {
      // ... existing body unchanged
    }),

  // ... getById, create, update, archive, untrack, retrack unchanged ...

  list: protectedProcedure          // was: listAll
    .input(z.object({
      today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      page: z.number().int().min(0).default(0),
      pageSize: z.number().int().min(1).max(100).default(10),
      search: z.string().max(255).optional(),
      filter: z.enum(["all", "build", "break"]).default("all"),
      sort: z.enum(["newest", "name"]).default("newest"),
    }))
    .query(async ({ ctx, input }) => {
      // ... existing listAll body unchanged
    }),
```

- [ ] **Step 2: Update `routers.test.ts` to use new names**

```ts
// line 34 — was: c.habits.list({})
await expect(c.habits.listTracked({})).rejects.toThrow();

// line 51 — was: c.goals.list()
const result = await c.goals.list({});

// lines 57-58 — was: c.habits.list({ today: "2026-01-01" })
const result = await c.habits.listTracked({ today: "2026-01-01" });
expect(Array.isArray(result)).toBe(true);
```

- [ ] **Step 3: Run backend tests**

```bash
pnpm --filter backend test
```
Expected: all non-skipped tests pass.

- [ ] **Step 4: Commit**

```bash
git add backend/src/routers/habits.ts backend/src/__tests__/routers.test.ts
git commit -m "refactor(backend): rename habits.list→listTracked, habits.listAll→list"
```

---

### Task 2: Frontend — update all renamed procedure call sites

**Files:**
- Modify: `frontend/src/routes/index.tsx`
- Modify: `frontend/src/routes/goals.new.tsx`
- Modify: `frontend/src/components/HabitCard.tsx`
- Modify: `frontend/src/routes/habits.$habitId.tsx`
- Modify: `frontend/src/routes/habits.$habitId_.edit.tsx`
- Modify: `frontend/src/routes/habits.index.tsx`

- [ ] **Step 1: `index.tsx` — update query**

```ts
// was: trpc.habits.list.useQuery({ today })
const habits = trpc.habits.listTracked.useQuery({ today });
```

- [ ] **Step 2: `goals.new.tsx` — update query**

```ts
// was: trpc.habits.list.useQuery({})
const habits = trpc.habits.listTracked.useQuery({});
```

- [ ] **Step 3: `HabitCard.tsx` — update invalidations (add `list` alongside `listTracked`)**

Every mutation must invalidate both — `listTracked` keeps the dashboard fresh, `list` keeps the management page fresh.

```ts
// toggle onSuccess
utils.habits.listTracked.invalidate();
utils.habits.list.invalidate();
utils.habits.getById.invalidate({ id: habit.id });

// untrack onSuccess
utils.habits.listTracked.invalidate();
utils.habits.list.invalidate();
```

- [ ] **Step 4: `habits.$habitId.tsx` — update invalidations**

```ts
// retrack onSuccess
utils.habits.getById.invalidate({ id });
utils.habits.listTracked.invalidate();
utils.habits.list.invalidate();
```

- [ ] **Step 5: `habits.$habitId_.edit.tsx` — update invalidations**

```ts
// update onSuccess
utils.habits.getById.invalidate({ id });
utils.habits.listTracked.invalidate();
utils.habits.list.invalidate();

// archive onSuccess
utils.habits.listTracked.invalidate();
utils.habits.list.invalidate();
```

- [ ] **Step 6: `habits.index.tsx` — update query to new `habits.list`**

```ts
// was: trpc.habits.listAll.useQuery({ today: ..., page, pageSize, search, filter, sort })
const result = trpc.habits.list.useQuery({
  today: localToday(),
  page,
  pageSize: PAGE_SIZE,
  search: search || undefined,
  filter,
  sort,
});
```

- [ ] **Step 7: Verify TypeScript compiles**

```bash
pnpm --filter frontend build
```
Expected: no type errors.

- [ ] **Step 8: Commit**

```bash
git add frontend/src/routes/index.tsx frontend/src/routes/goals.new.tsx \
  frontend/src/components/HabitCard.tsx frontend/src/routes/habits.\$habitId.tsx \
  frontend/src/routes/habits.\$habitId_.edit.tsx frontend/src/routes/habits.index.tsx
git commit -m "refactor(frontend): update call sites for habits procedure rename"
```

---

### Task 3: Backend — `habits.list` bi-directional sort

**Files:**
- Modify: `backend/src/routers/habits.ts`
- Modify: `backend/src/__tests__/routers.test.ts`

Replace the single `sort` enum with `sortBy` + `sortDir` so the frontend can toggle direction independently.

- [ ] **Step 1: Write a failing test for `sortDir`**

In `routers.test.ts`, add inside `maybe("router integration", () => {`:

```ts
it("habits.list accepts sortDir param", async () => {
  const { caller: c } = caller(cookie);
  const asc = await c.habits.list({ today: "2026-01-01", sortBy: "name", sortDir: "asc" });
  const desc = await c.habits.list({ today: "2026-01-01", sortBy: "name", sortDir: "desc" });
  expect(asc.items).toBeDefined();
  expect(desc.items).toBeDefined();
});
```

- [ ] **Step 2: Run test to confirm it fails**

```bash
pnpm --filter backend test
```
Expected: FAIL — `sortBy` / `sortDir` not in schema.

- [ ] **Step 3: Update `habits.list` input schema and query in `habits.ts`**

```ts
list: protectedProcedure
  .input(z.object({
    today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    page: z.number().int().min(0).default(0),
    pageSize: z.number().int().min(1).max(100).default(10),
    search: z.string().max(255).optional(),
    filter: z.enum(["all", "build", "break"]).default("all"),
    sortBy: z.enum(["date", "name"]).default("date"),
    sortDir: z.enum(["asc", "desc"]).default("desc"),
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

    const orderByClause = input.sortBy === "name"
      ? (input.sortDir === "asc" ? asc(habits.name) : desc(habits.name))
      : (input.sortDir === "asc" ? asc(habits.createdAt) : desc(habits.createdAt));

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
```

- [ ] **Step 4: Run tests to confirm passing**

```bash
pnpm --filter backend test
```
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add backend/src/routers/habits.ts backend/src/__tests__/routers.test.ts
git commit -m "feat(backend): habits.list bi-directional sort (sortBy + sortDir)"
```

---

### Task 4: Frontend — habits list page: labeled filters + bi-directional sort

**Files:**
- Modify: `frontend/src/routes/habits.index.tsx`

- [ ] **Step 1: Update state and query params**

Replace:
```ts
const [sort, setSort] = useState<"newest" | "name">("newest");
```
With:
```ts
const [sortBy, setSortBy] = useState<"date" | "name">("date");
const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
```

Update the query:
```ts
const result = trpc.habits.list.useQuery({
  today: localToday(),
  page,
  pageSize: PAGE_SIZE,
  search: search || undefined,
  filter,
  sortBy,
  sortDir,
});
```

Update the `useEffect` reset:
```ts
useEffect(() => { setPage(0); }, [filter, sortBy, sortDir]);
```

- [ ] **Step 2: Replace the filter/sort controls with labeled versions**

```tsx
<div className="flex flex-wrap gap-2 items-center">
  <Input
    placeholder="Search habits…"
    value={searchInput}
    onChange={(e) => setSearchInput(e.target.value)}
    className="max-w-xs"
  />
  <div className="flex items-center gap-1">
    <span className="text-sm text-muted-foreground">Type</span>
    <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
      <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All</SelectItem>
        <SelectItem value="build">Build</SelectItem>
        <SelectItem value="break">Break</SelectItem>
      </SelectContent>
    </Select>
  </div>
  <div className="flex items-center gap-1">
    <span className="text-sm text-muted-foreground">Sort</span>
    <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
      <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="date">Date</SelectItem>
        <SelectItem value="name">Name</SelectItem>
      </SelectContent>
    </Select>
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => setSortDir((d) => d === "asc" ? "desc" : "asc")}
    >
      {sortDir === "asc" ? "↑" : "↓"}
    </Button>
  </div>
</div>
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/routes/habits.index.tsx
git commit -m "feat(frontend): habits list labeled filters + bi-directional sort"
```

---

### Task 5: Backend — `goals.list` status filter, rename filter→type, bi-directional sort

**Files:**
- Modify: `backend/src/routers/goals.ts`
- Modify: `backend/src/__tests__/routers.test.ts`

New imports needed in `goals.ts`: `isNull`, `isNotNull`, `gte`, `lt`.

- [ ] **Step 1: Write failing test for `status` param**

In `routers.test.ts`, add:

```ts
it("goals.list filters by status=active", async () => {
  const { caller: c } = caller(cookie);
  const result = await c.goals.list({ status: "active", today: "2026-01-01" });
  expect(result.items).toBeDefined();
  expect(result.total).toBeGreaterThanOrEqual(0);
});
```

- [ ] **Step 2: Run to confirm it fails**

```bash
pnpm --filter backend test
```
Expected: FAIL — `status` / `today` not in schema.

- [ ] **Step 3: Update `goals.ts` imports**

```ts
import { and, eq, like, or, isNull, isNotNull, gte, lt, asc, desc, sql } from "drizzle-orm";
```

- [ ] **Step 4: Rewrite `goals.list` input schema and query**

```ts
list: protectedProcedure
  .input(z.object({
    today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    page: z.number().int().min(0).default(0),
    pageSize: z.number().int().min(1).max(100).default(10),
    search: z.string().max(255).optional(),
    status: z.enum(["all", "active", "upcoming", "past"]).default("all"),
    type: z.enum(["all", "streak", "count"]).default("all"),
    sortBy: z.enum(["date", "title", "value"]).default("date"),
    sortDir: z.enum(["asc", "desc"]).default("asc"),
  }).optional())
  .query(async ({ ctx, input }) => {
    const page = input?.page ?? 0;
    const pageSize = input?.pageSize ?? 10;
    const search = input?.search;
    const status = input?.status ?? "all";
    const type = input?.type ?? "all";
    const sortBy = input?.sortBy ?? "date";
    const sortDir = input?.sortDir ?? "asc";
    const today = input?.today ?? new Date().toISOString().slice(0, 10);

    const statusCondition = (() => {
      if (status === "active") return and(
        isNull(goals.achievedAt),
        gte(goals.targetDate, today),
        or(eq(goals.targetType, "streak"), and(isNotNull(goals.periodStart), sql`${goals.periodStart} <= ${today}`)),
      );
      if (status === "upcoming") return and(
        isNull(goals.achievedAt),
        eq(goals.targetType, "count"),
        sql`${goals.periodStart} > ${today}`,
      );
      if (status === "past") return or(
        isNotNull(goals.achievedAt),
        lt(goals.targetDate, today),
      );
      return undefined;
    })();

    const conditions = and(
      eq(habits.userId, ctx.userId),
      search
        ? or(like(goals.title, `%${search}%`), like(habits.name, `%${search}%`))
        : undefined,
      type !== "all" ? eq(goals.targetType, type as "streak" | "count") : undefined,
      statusCondition,
    );

    const orderByClause =
      sortBy === "title" ? (sortDir === "asc" ? asc(goals.title) : desc(goals.title)) :
      sortBy === "value" ? (sortDir === "asc" ? asc(goals.targetValue) : desc(goals.targetValue)) :
      (sortDir === "asc" ? asc(goals.targetDate) : desc(goals.targetDate));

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

- [ ] **Step 5: Update `goals.list()` call in test to pass `{}`**

```ts
// routers.test.ts — was: c.goals.list()
const result = await c.goals.list({});
```

- [ ] **Step 6: Run tests to confirm passing**

```bash
pnpm --filter backend test
```
Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add backend/src/routers/goals.ts backend/src/__tests__/routers.test.ts
git commit -m "feat(backend): goals.list status filter, type param, bi-directional sort"
```

---

### Task 6: Frontend — goals list page: status + type filters (labeled), bi-directional sort

**Files:**
- Modify: `frontend/src/routes/goals.index.tsx`

- [ ] **Step 1: Replace state**

```ts
const [filter, setFilter] = useState<"all" | "streak" | "count">("all");
const [sort, setSort] = useState<"date_asc" | "title_asc" | "value_desc">("date_asc");
```
→
```ts
const [status, setStatus] = useState<"all" | "active" | "upcoming" | "past">("all");
const [type, setType] = useState<"all" | "streak" | "count">("all");
const [sortBy, setSortBy] = useState<"date" | "title" | "value">("date");
const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
```

- [ ] **Step 2: Update `useEffect` reset**

```ts
useEffect(() => { setPage(0); }, [status, type, sortBy, sortDir]);
```

- [ ] **Step 3: Update query call**

```ts
const result = trpc.goals.list.useQuery({
  page,
  pageSize: PAGE_SIZE,
  search: search || undefined,
  status,
  type,
  sortBy,
  sortDir,
});
```

- [ ] **Step 4: Replace filter/sort controls**

```tsx
<div className="flex flex-wrap gap-2 items-center">
  <Input
    placeholder="Search goals…"
    value={searchInput}
    onChange={(e) => setSearchInput(e.target.value)}
    className="max-w-xs"
  />
  <div className="flex items-center gap-1">
    <span className="text-sm text-muted-foreground">Status</span>
    <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
      <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All</SelectItem>
        <SelectItem value="active">Active</SelectItem>
        <SelectItem value="upcoming">Upcoming</SelectItem>
        <SelectItem value="past">Past</SelectItem>
      </SelectContent>
    </Select>
  </div>
  <div className="flex items-center gap-1">
    <span className="text-sm text-muted-foreground">Type</span>
    <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
      <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All</SelectItem>
        <SelectItem value="streak">Streak</SelectItem>
        <SelectItem value="count">Count</SelectItem>
      </SelectContent>
    </Select>
  </div>
  <div className="flex items-center gap-1">
    <span className="text-sm text-muted-foreground">Sort</span>
    <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
      <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="date">Date</SelectItem>
        <SelectItem value="title">Title</SelectItem>
        <SelectItem value="value">Value</SelectItem>
      </SelectContent>
    </Select>
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => setSortDir((d) => d === "asc" ? "desc" : "asc")}
    >
      {sortDir === "asc" ? "↑" : "↓"}
    </Button>
  </div>
</div>
```

- [ ] **Step 5: Commit**

```bash
git add frontend/src/routes/goals.index.tsx
git commit -m "feat(frontend): goals list status/type filters, labeled sort, bi-directional"
```

---

### Task 7: Frontend — habit detail: active goals only, remove toggle

**Files:**
- Modify: `frontend/src/routes/habits.$habitId.tsx`

The spec says show only active goals, no toggle. Remove `showAll`, `pastGoals`, `toggleShowAll`, and the "Show all / Hide past" button. Keep `activeGoals` as the only rendered list.

- [ ] **Step 1: Simplify `useHabitDetail` hook — remove all toggle/past logic**

Replace the entire hook body:

```ts
function useHabitDetail(id: number) {
  const today = localToday();
  const utils = trpc.useUtils();
  const habitQuery = trpc.habits.getById.useQuery({ id, today });

  const retrack = trpc.habits.retrack.useMutation({
    onSuccess: () => {
      utils.habits.getById.invalidate({ id });
      utils.habits.listTracked.invalidate();
    },
  });

  const h = habitQuery.data;

  const activeGoals = h
    ? h.goals.filter((g: any) => {
        if (g.achievedAt || g.progress.status === "failed") return false;
        const td = asDate(g.targetDate);
        if (td < today) return false;
        if (g.targetType === "count" && g.periodStart && asDate(g.periodStart) > today) return false;
        return true;
      })
    : [];

  return { isLoading: habitQuery.isLoading, h, today, activeGoals, retrack };
}
```

- [ ] **Step 2: Simplify `HabitDetailView` props type and remove toggle UI**

```ts
type DetailState = ReturnType<typeof useHabitDetail>;

function HabitDetailView(props: DetailState & { h: NonNullable<DetailState["h"]> }) {
  const { h, activeGoals, retrack } = props;
  // ... rest unchanged until the Goals Card
```

In the Goals Card, replace the header and content:

```tsx
<Card>
  <CardHeader className="flex-row items-center justify-between">
    <CardTitle>Goals</CardTitle>
    <Link to="/goals/new" search={{ habitId: h.id }}>
      <Button size="sm" variant="outline">Add goal</Button>
    </Link>
  </CardHeader>
  <CardContent className="space-y-4">
    {activeGoals.length === 0 && (
      <p className="text-sm text-muted-foreground">No active goals.</p>
    )}
    {activeGoals.map((g: any) => (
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
```

- [ ] **Step 3: Update `HabitDetail` thin wrapper**

```ts
function HabitDetail() {
  const { habitId } = useParams({ from: "/habits/$habitId" });
  const id = Number(habitId);
  const state = useHabitDetail(id);
  if (state.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!state.h) return <p>Not found.</p>;
  return <HabitDetailView {...state} h={state.h} />;
}
```

- [ ] **Step 4: Commit**

```bash
git add frontend/src/routes/habits.\$habitId.tsx
git commit -m "feat(frontend): habit detail shows active goals only, remove toggle"
```

---

### Task 8: Backend — `goals.getById` include `habitName`

**Files:**
- Modify: `backend/src/routers/goals.ts`

- [ ] **Step 1: Add `habitName` to the `getById` select**

```ts
getById: protectedProcedure
  .input(z.object({ id: z.number() }))
  .query(async ({ ctx, input }) => {
    const rows = await ctx.db
      .select({
        id: goals.id,
        habitId: goals.habitId,
        habitName: habits.name,        // ← add this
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

- [ ] **Step 2: Commit**

```bash
git add backend/src/routers/goals.ts
git commit -m "feat(backend): goals.getById includes habitName"
```

---

### Task 9: Frontend — edit goal: show habit name + delete confirmation

**Files:**
- Modify: `frontend/src/routes/goals.$goalId.edit.tsx`

`goals.getById` now returns `habitName`. Show it as a read-only field. Wrap the Delete button in an `AlertDialog`.

- [ ] **Step 1: Add `AlertDialog` import**

```ts
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/dialog";
```

- [ ] **Step 2: Add habit name read-only field above the form fields**

Inside the `<form>`, before the title `FormField`:

```tsx
<FormItem>
  <FormLabel>Habit</FormLabel>
  <p className="text-sm py-2 px-3 rounded-lg border bg-muted text-muted-foreground">
    {goal.habitName}
  </p>
</FormItem>
```

- [ ] **Step 3: Wrap Delete button in `AlertDialog`**

Replace:
```tsx
<Button type="button" variant="destructive" onClick={() => del.mutate({ id })}>Delete</Button>
```
With:
```tsx
<AlertDialog>
  <AlertDialogTrigger asChild>
    <Button type="button" variant="destructive">Delete</Button>
  </AlertDialogTrigger>
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>Delete goal?</AlertDialogTitle>
      <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel>Cancel</AlertDialogCancel>
      <AlertDialogAction onClick={() => del.mutate({ id })}>Delete</AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
```

- [ ] **Step 4: Commit**

```bash
git add frontend/src/routes/goals.\$goalId.edit.tsx
git commit -m "feat(frontend): edit goal shows habit name + delete confirmation"
```

---

### Task 10: Frontend — edit habit: archive confirmation

**Files:**
- Modify: `frontend/src/routes/habits.$habitId_.edit.tsx`

- [ ] **Step 1: Add `AlertDialog` import**

```ts
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/dialog";
```

- [ ] **Step 2: Wrap Archive button in `AlertDialog`**

Replace:
```tsx
<Button type="button" variant="destructive" onClick={() => archive.mutate({ id })}>Archive</Button>
```
With:
```tsx
<AlertDialog>
  <AlertDialogTrigger asChild>
    <Button type="button" variant="destructive">Archive</Button>
  </AlertDialogTrigger>
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>Archive habit?</AlertDialogTitle>
      <AlertDialogDescription>
        This habit will be removed from your dashboard. Your history is preserved.
      </AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel>Cancel</AlertDialogCancel>
      <AlertDialogAction onClick={() => archive.mutate({ id })}>Archive</AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/routes/habits.\$habitId_.edit.tsx
git commit -m "feat(frontend): archive habit confirmation dialog"
```

---

### Task 11: Backend — fix `any` types in routers

**Files:**
- Modify: `backend/src/routers/habits.ts`
- Modify: `backend/src/routers/goals.ts`

`Context` is exported from `trpc.ts`. `DB` is exported from `db/client.ts`. `Habit` and `Goal` are exported from `db/schema.ts`.

- [ ] **Step 1: Update imports in `habits.ts`**

```ts
import type { Context } from "../trpc/trpc.js";
import type { DB } from "../db/client.js";
import type { Habit } from "../db/schema.js";
```

- [ ] **Step 2: Fix `loadLogDates` and helper functions**

```ts
async function loadLogDates(db: DB, habitId: number): Promise<string[]> {
  const rows = await db.select({ d: habitLogs.loggedDate }).from(habitLogs).where(eq(habitLogs.habitId, habitId));
  return rows.map((r) => typeof r.d === "string" ? r.d : new Date(r.d as Date).toISOString().slice(0, 10));
}

async function requireOwnHabit(ctx: Context & { userId: number }, habitId: number) {
  const [habit] = await ctx.db.select({ id: habits.id }).from(habits).where(and(eq(habits.id, habitId), eq(habits.userId, ctx.userId)));
  if (!habit) throw new TRPCError({ code: "NOT_FOUND" });
  return habit;
}
```

- [ ] **Step 3: Fix `.map` callbacks in `habits.ts`**

Replace `async (h: any) =>` with `async (h: Habit) =>` in both `listTracked` and `list` queries.

- [ ] **Step 4: Update imports in `goals.ts`**

```ts
import type { Context } from "../trpc/trpc.js";
```

- [ ] **Step 5: Fix helper functions in `goals.ts`**

```ts
async function requireOwnHabit(ctx: Context & { userId: number }, habitId: number) {
  const [habit] = await ctx.db.select({ id: habits.id }).from(habits).where(and(eq(habits.id, habitId), eq(habits.userId, ctx.userId)));
  if (!habit) throw new TRPCError({ code: "NOT_FOUND" });
}

async function requireOwnGoal(ctx: Context & { userId: number }, goalId: number) {
  const [row] = await ctx.db.select({ goalId: goals.id, userId: habits.userId }).from(goals).innerJoin(habits, eq(goals.habitId, habits.id)).where(eq(goals.id, goalId));
  if (!row || row.userId !== ctx.userId) throw new TRPCError({ code: "NOT_FOUND" });
}
```

- [ ] **Step 6: Run tests**

```bash
pnpm --filter backend test
```
Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add backend/src/routers/habits.ts backend/src/routers/goals.ts
git commit -m "refactor(backend): replace any types with Drizzle/tRPC inferred types"
```

---

### Task 12: Frontend — fix `any` types in `habits.$habitId.tsx`

**Files:**
- Modify: `frontend/src/routes/habits.$habitId.tsx`

The `g: any` casts in `activeGoals` filter can be replaced with the tRPC inferred type.

- [ ] **Step 1: Export `RouterOutputs` from `frontend/src/lib/trpc.ts`**

Add after the `trpc` export:
```ts
import type { inferRouterOutputs } from "@trpc/server";
export type RouterOutputs = inferRouterOutputs<AppRouter>;
```

- [ ] **Step 2: Add type import in `habits.$habitId.tsx`**

```ts
import type { RouterOutputs } from "@/lib/trpc";
type HabitGoal = RouterOutputs["habits"]["getById"]["goals"][number];
```

- [ ] **Step 3: Replace `g: any` casts**

In `activeGoals` filter: `h.goals.filter((g: HabitGoal) => {`

In `HabitDetailView`: `{activeGoals.map((g: HabitGoal) =>`

- [ ] **Step 4: Verify build**

```bash
pnpm --filter frontend build
```
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/trpc.ts frontend/src/routes/habits.\$habitId.tsx
git commit -m "refactor(frontend): replace goal any casts with RouterOutputs type"
```
