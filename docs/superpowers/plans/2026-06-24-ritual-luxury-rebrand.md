# Ritual Luxury Rebrand Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebrand Habit Shaper to "Ritual" with a dark & opulent visual identity — near-black canvas, warm gold accents, Cormorant Garamond serif headings, green/red habit-type coding.

**Architecture:** Pure frontend visual overhaul. All changes live in `frontend/src/` — no backend, no API, no schema changes. The design token swap in `index.css` propagates through shadcn/ui automatically; targeted component edits handle the handful of elements that need more than token inheritance.

**Tech Stack:** React 19, Tailwind CSS v4, shadcn/ui (CVA), `@fontsource-variable` (fonts), TanStack Router, pnpm workspaces.

## Global Constraints

- No copy changes — all button labels, empty states, and page headings stay functionally identical (only styling classes change)
- No backend changes, no new routes, no new features
- Dark-only — no light mode; `.dark {}` block and `@custom-variant dark` are removed from `index.css`
- Semantic colors: build = `oklch(0.60 0.12 155)` (green), break = `oklch(0.55 0.18 25)` (red)
- Gold accent = `oklch(0.78 0.12 85)` — used for `--primary`, CTAs, active nav, focus rings, progress
- Heading font = Cormorant Garamond Variable (`@fontsource-variable/cormorant-garamond`)
- Body font = Geist Variable (existing, unchanged)
- Ticket number: ask the user for a ticket number before committing, per project convention
- Dev server: `pnpm --filter frontend dev` (run from repo root)
- All visual verification is done in the browser — there is no frontend unit test suite

---

## File Map

| File | Task | Change |
|---|---|---|
| `frontend/package.json` | 1 | Add `@fontsource-variable/cormorant-garamond` dependency |
| `frontend/src/index.css` | 1 | Replace all color tokens; add font import; set `--font-heading`; add `--habit-build`/`--habit-break`; remove `.dark {}` and `@custom-variant dark` |
| `frontend/src/routes/__root.tsx` | 2 | `max-w-4xl` → `max-w-5xl`, `p-6` → `px-8 py-8` |
| `frontend/src/components/Nav.tsx` | 3 | Ritual wordmark, separator, gold active link, `h-16`, `max-w-5xl px-8` |
| `frontend/src/components/ui/badge.tsx` | 4 | Add `habit-build` and `habit-break` CVA variants |
| `frontend/src/components/HabitCard.tsx` | 5 | Left border accent, button variants, streak highlight, new badge variants |
| `frontend/src/routes/login.tsx` | 6 | Full-bleed dark layout, centered card, Ritual wordmark, tagline |
| `frontend/src/routes/register.tsx` | 6 | Same as login |
| `frontend/src/routes/index.tsx` | 7 | Section headings in Cormorant Garamond |
| `frontend/src/routes/habits.index.tsx` | 7 | `h1` in serif |
| `frontend/src/routes/goals.index.tsx` | 7 | `h1` and goal title rows in serif |
| `frontend/src/routes/habits.$habitId.tsx` | 7 | Habit name `h1` in serif |
| `frontend/src/components/GoalProgress.tsx` | 8 | Goal title in Cormorant Garamond |
| `.gitignore` | 9 | Add `.superpowers/` |

---

### Task 1: Install Cormorant Garamond + replace design tokens in index.css

**Files:**
- Modify: `frontend/package.json`
- Modify: `frontend/src/index.css`

**Interfaces:**
- Produces: CSS custom properties `--habit-build`, `--habit-break`, `--font-heading` and updated `--primary`/`--background`/`--card`/etc. used by all subsequent tasks

- [ ] **Step 1: Install the font package**

Run from repo root:
```bash
pnpm --filter frontend add @fontsource-variable/cormorant-garamond
```

Expected: `frontend/package.json` gains `"@fontsource-variable/cormorant-garamond": "^5.x.x"` in dependencies.

- [ ] **Step 2: Replace `frontend/src/index.css` entirely**

Replace the full file with:

```css
@import "tailwindcss";
@import "tw-animate-css";
@import "shadcn/tailwind.css";
@import "@fontsource-variable/geist";
@import "@fontsource-variable/cormorant-garamond";

@theme inline {
    --font-heading: 'Cormorant Garamond Variable', serif;
    --font-sans: 'Geist Variable', sans-serif;
    --color-sidebar-ring: var(--sidebar-ring);
    --color-sidebar-border: var(--sidebar-border);
    --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
    --color-sidebar-accent: var(--sidebar-accent);
    --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
    --color-sidebar-primary: var(--sidebar-primary);
    --color-sidebar-foreground: var(--sidebar-foreground);
    --color-sidebar: var(--sidebar);
    --color-chart-5: var(--chart-5);
    --color-chart-4: var(--chart-4);
    --color-chart-3: var(--chart-3);
    --color-chart-2: var(--chart-2);
    --color-chart-1: var(--chart-1);
    --color-ring: var(--ring);
    --color-input: var(--input);
    --color-border: var(--border);
    --color-destructive: var(--destructive);
    --color-accent-foreground: var(--accent-foreground);
    --color-accent: var(--accent);
    --color-muted-foreground: var(--muted-foreground);
    --color-muted: var(--muted);
    --color-secondary-foreground: var(--secondary-foreground);
    --color-secondary: var(--secondary);
    --color-primary-foreground: var(--primary-foreground);
    --color-primary: var(--primary);
    --color-popover-foreground: var(--popover-foreground);
    --color-popover: var(--popover);
    --color-card-foreground: var(--card-foreground);
    --color-card: var(--card);
    --color-foreground: var(--foreground);
    --color-background: var(--background);
    --radius-sm: calc(var(--radius) * 0.6);
    --radius-md: calc(var(--radius) * 0.8);
    --radius-lg: var(--radius);
    --radius-xl: calc(var(--radius) * 1.4);
    --radius-2xl: calc(var(--radius) * 1.8);
    --radius-3xl: calc(var(--radius) * 2.2);
    --radius-4xl: calc(var(--radius) * 2.6);
}

:root {
    --background: oklch(0.09 0.005 85);
    --foreground: oklch(0.94 0 0);
    --card: oklch(0.13 0.005 85);
    --card-foreground: oklch(0.94 0 0);
    --popover: oklch(0.13 0.005 85);
    --popover-foreground: oklch(0.94 0 0);
    --primary: oklch(0.78 0.12 85);
    --primary-foreground: oklch(0.10 0 0);
    --secondary: oklch(0.18 0.005 85);
    --secondary-foreground: oklch(0.94 0 0);
    --muted: oklch(0.18 0.005 85);
    --muted-foreground: oklch(0.52 0.02 85);
    --accent: oklch(0.78 0.12 85);
    --accent-foreground: oklch(0.10 0 0);
    --destructive: oklch(0.55 0.18 25);
    --border: oklch(0.25 0.03 85);
    --input: oklch(0.20 0.01 85);
    --ring: oklch(0.78 0.12 85 / 40%);
    --chart-1: oklch(0.78 0.12 85);
    --chart-2: oklch(0.60 0.12 155);
    --chart-3: oklch(0.55 0.18 25);
    --chart-4: oklch(0.52 0.02 85);
    --chart-5: oklch(0.25 0.03 85);
    --radius: 0.625rem;
    --sidebar: oklch(0.11 0.005 85);
    --sidebar-foreground: oklch(0.94 0 0);
    --sidebar-primary: oklch(0.78 0.12 85);
    --sidebar-primary-foreground: oklch(0.10 0 0);
    --sidebar-accent: oklch(0.18 0.005 85);
    --sidebar-accent-foreground: oklch(0.94 0 0);
    --sidebar-border: oklch(0.25 0.03 85);
    --sidebar-ring: oklch(0.78 0.12 85 / 40%);
    /* Habit-type semantic colors */
    --habit-build: oklch(0.60 0.12 155);
    --habit-break: oklch(0.55 0.18 25);
}

@layer base {
  * {
    @apply border-border outline-ring/50;
    }
  body {
    @apply bg-background text-foreground;
    }
  html {
    @apply font-sans;
    }
}
```

- [ ] **Step 3: Start dev server and verify base palette**

```bash
pnpm --filter frontend dev
```

Open http://localhost:5173. The app should now render on a near-black background with platinum text. If you see a white background, the `:root` swap didn't apply — check that the old `.dark {}` class is not present in the file (it should have been removed in Step 2).

- [ ] **Step 4: Commit**

```bash
git add frontend/package.json frontend/src/index.css pnpm-lock.yaml
git commit -m "feat: install Cormorant Garamond and apply Ritual dark design tokens"
```

---

### Task 2: Widen root layout container

**Files:**
- Modify: `frontend/src/routes/__root.tsx`

**Interfaces:**
- Consumes: nothing (standalone layout change)
- Produces: wider `max-w-5xl` content container with `px-8 py-8` padding used by all page routes

- [ ] **Step 1: Update `__root.tsx`**

Replace:
```tsx
<main className="max-w-4xl mx-auto p-6">
```
With:
```tsx
<main className="max-w-5xl mx-auto px-8 py-8">
```

- [ ] **Step 2: Verify in browser**

Reload http://localhost:5173. The content area should be slightly wider with more horizontal breathing room.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/routes/__root.tsx
git commit -m "feat(layout): widen content container to max-w-5xl with px-8 py-8"
```

---

### Task 3: Rebuild Nav with Ritual wordmark

**Files:**
- Modify: `frontend/src/components/Nav.tsx`

**Interfaces:**
- Consumes: `--primary` (gold) and `--border` tokens from Task 1
- Produces: Nav with "Ritual" wordmark in Cormorant Garamond, gold active-link underline, `h-16` height

- [ ] **Step 1: Replace `Nav.tsx`**

```tsx
import { Link, useNavigate } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";

export function Nav() {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery(undefined, { retry: false });
  const logout = trpc.auth.logout.useMutation({
    onSuccess: () => {
      utils.auth.me.reset();
      navigate({ to: "/login" });
    },
  });

  if (!me.data) return null;

  return (
    <nav className="border-b border-border">
      <div className="max-w-5xl mx-auto px-8 h-16 flex items-center gap-6">
        <Link
          to="/"
          className="font-heading text-xl tracking-[0.22em] uppercase text-primary mr-2"
        >
          Ritual
        </Link>
        <span className="w-px h-4 bg-border" />
        <Link to="/" className="text-sm text-muted-foreground [&.active]:text-foreground [&.active]:border-b [&.active]:border-primary [&.active]:pb-0.5">
          Dashboard
        </Link>
        <Link to="/habits" className="text-sm text-muted-foreground [&.active]:text-foreground [&.active]:border-b [&.active]:border-primary [&.active]:pb-0.5">
          Habits
        </Link>
        <Link to="/goals" className="text-sm text-muted-foreground [&.active]:text-foreground [&.active]:border-b [&.active]:border-primary [&.active]:pb-0.5">
          Goals
        </Link>
        <Button variant="ghost" size="sm" className="ml-auto text-muted-foreground" onClick={() => logout.mutate()}>
          Logout
        </Button>
      </div>
    </nav>
  );
}
```

- [ ] **Step 2: Verify in browser**

Reload http://localhost:5173. The nav should show "RITUAL" in a serif gold font, a thin vertical separator, and the active link should have a gold underline instead of bold text. The nav bar should be taller than before.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/Nav.tsx
git commit -m "feat(nav): Ritual wordmark in Cormorant Garamond with gold active-link accent"
```

---

### Task 4: Add habit-type badge variants

**Files:**
- Modify: `frontend/src/components/ui/badge.tsx`

**Interfaces:**
- Consumes: `--habit-build` and `--habit-break` CSS custom properties from Task 1
- Produces: `Badge` component with new `variant` values `"habit-build"` and `"habit-break"`, consumed by Task 5

- [ ] **Step 1: Add variants to `badge.tsx`**

In `frontend/src/components/ui/badge.tsx`, add two entries to the `variant` object inside `badgeVariants`:

```tsx
"habit-build":
  "bg-[oklch(0.60_0.12_155/0.15)] text-[oklch(0.60_0.12_155)] border-[oklch(0.60_0.12_155/0.3)]",
"habit-break":
  "bg-[oklch(0.55_0.18_25/0.15)] text-[oklch(0.55_0.18_25)] border-[oklch(0.55_0.18_25/0.3)]",
```

After the change, the `variants.variant` object looks like:

```tsx
variant: {
  default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
  secondary:
    "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
  destructive:
    "bg-destructive/10 text-destructive focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:focus-visible:ring-destructive/40 [a]:hover:bg-destructive/20",
  outline:
    "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
  ghost:
    "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",
  link: "text-primary underline-offset-4 hover:underline",
  "habit-build":
    "bg-[oklch(0.60_0.12_155/0.15)] text-[oklch(0.60_0.12_155)] border-[oklch(0.60_0.12_155/0.3)]",
  "habit-break":
    "bg-[oklch(0.55_0.18_25/0.15)] text-[oklch(0.55_0.18_25)] border-[oklch(0.55_0.18_25/0.3)]",
},
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/components/ui/badge.tsx
git commit -m "feat(badge): add habit-build and habit-break variants for green/red type coding"
```

---

### Task 5: Restyle HabitCard with type accent, button states, streak highlight

**Files:**
- Modify: `frontend/src/components/HabitCard.tsx`

**Interfaces:**
- Consumes: `"habit-build"` / `"habit-break"` Badge variants from Task 4; `--habit-build` / `--habit-break` CSS vars from Task 1
- Produces: HabitCard with left colored border, gold/green/red buttons, prominent streak number

- [ ] **Step 1: Replace `HabitCard.tsx`**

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
    streak: number | null;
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
      utils.habits.listTracked.invalidate();
      utils.habits.list.invalidate();
      utils.habits.getById.invalidate({ id: habit.id });
    },
  });
  const untrack = trpc.habits.untrack.useMutation({
    onSuccess: () => {
      utils.habits.listTracked.invalidate();
      utils.habits.list.invalidate();
    },
  });

  const streakLabel = habit.type === "build" ? "day streak" : "days clean";
  const actionLabel =
    habit.type === "build"
      ? loggedToday ? "Completed ✓" : "Mark complete"
      : loggedToday ? "Relapsed today" : "Mark relapse";

  const borderAccent =
    habit.type === "build"
      ? "border-l-[3px] border-l-[var(--habit-build)]"
      : "border-l-[3px] border-l-[var(--habit-break)]";

  // Button styling: build uses green, break uses red
  const actionButtonClass =
    habit.type === "build"
      ? loggedToday
        ? "border border-[var(--habit-build)] text-[var(--habit-build)] bg-transparent hover:bg-[oklch(0.60_0.12_155/0.08)]"
        : "bg-[var(--habit-build)] text-white hover:bg-[oklch(0.55_0.12_155)]"
      : loggedToday
        ? "border border-[var(--habit-break)] text-[var(--habit-break)] bg-transparent hover:bg-[oklch(0.55_0.18_25/0.08)]"
        : "bg-[var(--habit-break)] text-white hover:bg-[oklch(0.50_0.18_25)]";

  return (
    <Card className={borderAccent}>
      <CardContent className="flex items-center justify-between py-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link
              to="/habits/$habitId"
              params={{ habitId: String(habit.id) }}
              className="font-medium hover:underline"
            >
              {habit.name}
            </Link>
            <Badge variant={habit.type === "build" ? "habit-build" : "habit-break"}>
              {habit.type}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {habit.type === "break" && habit.streak === null
              ? "No relapses"
              : <><span className="font-medium text-foreground">{habit.streak}</span> {streakLabel}</>
            } · {habit.weekly.completed}/7 this week · {habit.monthly.completed}/{habit.monthly.total} this month
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            disabled={untrack.isPending}
            onClick={() => untrack.mutate({ id: habit.id })}
          >
            Untrack
          </Button>
          <button
            className={`inline-flex items-center justify-center rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${actionButtonClass}`}
            disabled={toggle.isPending}
            onClick={() => toggle.mutate({ habitId: habit.id, date: today })}
          >
            {actionLabel}
          </button>
        </div>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 2: Verify in browser**

Navigate to http://localhost:5173 (dashboard). Each habit card should show:
- A thin green left border for "build" habits, red for "break"
- A green/red pill badge instead of the old black/destructive one
- The streak number in bright platinum text
- Green fill button for "Mark complete", green outline when "Completed ✓"
- Red fill button for "Mark relapse", red outline when "Relapsed today"

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/HabitCard.tsx
git commit -m "feat(HabitCard): left type accent border, green/red button states, streak highlight"
```

---

### Task 6: Luxury login and register pages

**Files:**
- Modify: `frontend/src/routes/login.tsx`
- Modify: `frontend/src/routes/register.tsx`

**Interfaces:**
- Consumes: `--card`, `--border`, `--primary` tokens from Task 1
- Produces: full-bleed dark login/register pages with centered card and "Ritual" wordmark

- [ ] **Step 1: Replace `login.tsx`**

```tsx
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  const me = trpc.auth.me.useQuery(undefined, { retry: false });
  useEffect(() => { if (me.data) navigate({ to: "/" }); }, [me.data]);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
  });
  const login = trpc.auth.login.useMutation({
    onSuccess: (data) => {
      utils.auth.me.setData(undefined, data);
      navigate({ to: "/" });
    },
  });

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-card border border-border rounded-xl p-10">
        <h1 className="font-heading text-3xl tracking-[0.28em] uppercase text-primary text-center mb-1">
          Ritual
        </h1>
        <p className="text-sm text-muted-foreground text-center mb-8">
          Build the discipline that defines you.
        </p>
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
            {login.error && <p className="text-sm text-destructive">{login.error.message}</p>}
            <Button type="submit" className="w-full" disabled={login.isPending}>
              {login.isPending ? "Logging in…" : "Log in"}
            </Button>
          </form>
        </Form>
        <p className="text-sm text-muted-foreground mt-6 text-center">
          No account? <Link to="/register" className="text-primary underline underline-offset-4">Register</Link>
        </p>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Replace `register.tsx`**

```tsx
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-card border border-border rounded-xl p-10">
        <h1 className="font-heading text-3xl tracking-[0.28em] uppercase text-primary text-center mb-1">
          Ritual
        </h1>
        <p className="text-sm text-muted-foreground text-center mb-8">
          Build the discipline that defines you.
        </p>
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
            {registerMutation.error && <p className="text-sm text-destructive">{registerMutation.error.message}</p>}
            <Button type="submit" className="w-full" disabled={registerMutation.isPending}>
              {registerMutation.isPending ? "Creating…" : "Register"}
            </Button>
          </form>
        </Form>
        <p className="text-sm text-muted-foreground mt-6 text-center">
          Have an account? <Link to="/login" className="text-primary underline underline-offset-4">Log in</Link>
        </p>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Verify in browser**

Navigate to http://localhost:5173/login. You should see a full dark page with a centered card containing "RITUAL" in gold serif, the tagline, and the form below. The page must not show the Nav (it renders inside `__root.tsx` which guards it behind `me.data` — if Nav appears, confirm `Nav.tsx` still returns `null` when `!me.data`).

- [ ] **Step 4: Commit**

```bash
git add frontend/src/routes/login.tsx frontend/src/routes/register.tsx
git commit -m "feat(auth): luxury login/register pages with Ritual wordmark and centered card"
```

---

### Task 7: Apply serif headings to page routes

**Files:**
- Modify: `frontend/src/routes/index.tsx`
- Modify: `frontend/src/routes/habits.index.tsx`
- Modify: `frontend/src/routes/goals.index.tsx`
- Modify: `frontend/src/routes/habits.$habitId.tsx`

**Interfaces:**
- Consumes: `--font-heading` (Cormorant Garamond) from Task 1
- Produces: serif `h1`/`h2` headings on all main pages

- [ ] **Step 1: Update `routes/index.tsx` — section headings**

Replace both `<h2>` elements. Change:
```tsx
<h2 className="text-lg font-semibold mb-3">Building</h2>
```
to:
```tsx
<h2 className="font-heading text-2xl font-normal mb-3">Building</h2>
```

And:
```tsx
<h2 className="text-lg font-semibold mb-3">Breaking</h2>
```
to:
```tsx
<h2 className="font-heading text-2xl font-normal mb-3">Breaking</h2>
```

- [ ] **Step 2: Update `routes/habits.index.tsx` — h1**

Change:
```tsx
<h1 className="text-xl font-semibold">Habits</h1>
```
to:
```tsx
<h1 className="font-heading text-4xl font-normal">Habits</h1>
```

- [ ] **Step 3: Update `routes/goals.index.tsx` — h1 and goal title rows**

Change:
```tsx
<h1 className="text-xl font-semibold">Goals</h1>
```
to:
```tsx
<h1 className="font-heading text-4xl font-normal">Goals</h1>
```

Also update the goal title in the list rows — change:
```tsx
<div className="font-medium">{g.title}</div>
```
to:
```tsx
<div className="font-heading text-lg font-normal">{g.title}</div>
```

- [ ] **Step 4: Update `routes/habits.$habitId.tsx` — habit name h1**

Change:
```tsx
<h1 className="text-xl font-semibold">{h.name}</h1>
```
to:
```tsx
<h1 className="font-heading text-4xl font-normal">{h.name}</h1>
```

- [ ] **Step 5: Verify in browser**

Check all four routes: `/`, `/habits`, `/goals`, `/habits/<id>`. Each should show the page/section title in Cormorant Garamond — noticeably different from the Geist body text around it.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/routes/index.tsx frontend/src/routes/habits.index.tsx frontend/src/routes/goals.index.tsx frontend/src/routes/habits.\$habitId.tsx
git commit -m "feat(routes): apply Cormorant Garamond serif headings to all main pages"
```

---

### Task 8: Apply serif title to GoalProgress component

**Files:**
- Modify: `frontend/src/components/GoalProgress.tsx`

**Interfaces:**
- Consumes: `--font-heading` from Task 1; `--primary` for gold progress bar (already inherited via `bg-primary` in `progress.tsx` — no change needed there)
- Produces: GoalProgress with goal title in Cormorant Garamond

- [ ] **Step 1: Update `GoalProgress.tsx` — title element**

Change:
```tsx
<span>{title}</span>
```
to:
```tsx
<span className="font-heading text-lg font-normal">{title}</span>
```

- [ ] **Step 2: Verify in browser**

Navigate to `/habits/<id>` for a habit with active goals. Goal titles in the Goals card should render in the serif font. Progress bar fills gold (inherited from `--primary`).

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/GoalProgress.tsx
git commit -m "feat(GoalProgress): goal title in Cormorant Garamond serif"
```

---

### Task 9: Add .superpowers/ to .gitignore

**Files:**
- Modify: `.gitignore`

- [ ] **Step 1: Append to `.gitignore`**

Add this line at the end of `.gitignore`:
```
.superpowers/
```

- [ ] **Step 2: Commit**

```bash
git add .gitignore
git commit -m "chore: ignore .superpowers/ brainstorm artefacts"
```
