# Ritual — Luxury Rebrand Design Spec

**Date:** 2026-06-24
**Branch:** luxury-rebrand
**Scope:** Full visual overhaul of Habit Shaper → Ritual

---

## Overview

Rebrand the existing Habit Shaper app to "Ritual" — targeting a high-profile audience with a dark & opulent aesthetic. The rebrand is purely visual: copy language stays functional and clear. No new features, no backend changes.

---

## 1. Brand Identity

- **Name:** Habit Shaper → **Ritual**
- **Wordmark:** "RITUAL" in Cormorant Garamond, uppercase, letter-spacing `0.22em`, gold-coloured (`--primary`)
- **Tagline** (login page only): "Build the discipline that defines you."

---

## 2. Color Palette

The app runs dark-only. No light mode. All existing `.dark {}` tokens are replaced; the `:root {}` block becomes the single source of truth.

| Token | Value | Use |
|---|---|---|
| `--background` | `oklch(0.09 0.005 85)` | Near-black canvas |
| `--card` | `oklch(0.13 0.005 85)` | Card surfaces |
| `--foreground` | `oklch(0.94 0 0)` | Platinum-white body text |
| `--primary` | `oklch(0.78 0.12 85)` | Warm gold — CTAs, active nav, focus rings, progress |
| `--primary-foreground` | `oklch(0.10 0 0)` | Dark text on gold buttons |
| `--muted-foreground` | `oklch(0.52 0.02 85)` | Warm gray for secondary/meta text |
| `--border` | `oklch(0.25 0.03 85)` | Warm dark borders |
| `--accent` | `oklch(0.78 0.12 85)` | Same as `--primary` |
| `--accent-foreground` | `oklch(0.10 0 0)` | Dark text on accent |
| `--ring` | `oklch(0.78 0.12 85 / 40%)` | Gold focus ring |
| `--secondary` | `oklch(0.18 0.005 85)` | Slightly lighter dark |
| `--secondary-foreground` | `oklch(0.94 0 0)` | Foreground on secondary |
| `--muted` | `oklch(0.18 0.005 85)` | Muted backgrounds |
| `--popover` | `oklch(0.13 0.005 85)` | Popovers/dropdowns |
| `--popover-foreground` | `oklch(0.94 0 0)` | Text in popovers |
| `--destructive` | `oklch(0.55 0.18 25)` | Deep red for destructive actions |
| `--input` | `oklch(0.20 0.01 85)` | Input background |
| `--sidebar` | `oklch(0.11 0.005 85)` | (unused currently, kept for compatibility) |

**Semantic habit-type colors** — defined as CSS custom properties in `index.css` and referenced via Tailwind arbitrary values:
- `--habit-build: oklch(0.60 0.12 155)` — green for build habits (left card border, badge, complete button)
- `--habit-break: oklch(0.55 0.18 25)` — deep red for break habits (left card border, badge, relapse button)

Note: `--habit-break` shares the same value as `--destructive`, which is intentional — break habits and destructive UI actions use the same red.

**Dark-only:** Remove the `@custom-variant dark` line and the entire `.dark {}` block from `index.css`. The `:root {}` block is the single source of truth.

---

## 3. Typography

### Font additions
- **Install:** `@fontsource-variable/cormorant-garamond` (variable font)
- **Import** in `index.css` alongside existing Geist import

### Font roles
| Role | Font | Usage |
|---|---|---|
| `--font-heading` | Cormorant Garamond | `h1`, `h2`, goal names, nav wordmark, login logo |
| `--font-sans` | Geist Variable (existing) | All body text, labels, buttons, inputs, badges |

### Heading sizes
- Page `h1` (Dashboard, Habits, Goals): `text-4xl`, `font-normal`, Cormorant Garamond
- Goal card names: `text-xl`, `font-normal`, Cormorant Garamond
- Nav wordmark: `text-xl`, `tracking-[0.22em]`, `uppercase`, gold

---

## 4. Layout Changes

| Element | Before | After |
|---|---|---|
| Max content width | `max-w-4xl` | `max-w-5xl` |
| Horizontal padding | `px-6` | `px-8` |
| Nav height | `h-14` | `h-16` |
| Card list gap | `gap-4` (implicit) | `gap-3` |
| Page section spacing | standard | `mb-8` between major sections |

---

## 5. Component Changes

### Nav (`Nav.tsx`)
- Height: `h-16`
- Wordmark: "Ritual" in `font-heading text-xl tracking-[0.22em] uppercase text-primary`
- Separator: `<span>` with `w-px h-4 bg-border mx-2` between wordmark and nav links
- Active nav link: gold bottom border (`border-b border-primary pb-0.5`) instead of `font-medium`
- Max-width: `max-w-5xl`, padding: `px-8`

### HabitCard (`HabitCard.tsx`)
- Add `border-l-[3px]` left accent: `border-l-[var(--habit-build)]` for build, `border-l-[var(--habit-break)]` for break
- "Mark complete" button: `variant="default"` stays, but primary is now gold → auto-inherits
- "Completed ✓" button: `variant="outline"` with explicit green border/text classes
- "Mark relapse" button: `variant="destructive"` — deep red, inherits `--destructive`
- "Completed ✓" (break/relapsed today): `variant="outline"` with red border/text classes
- Streak number: wrap in `<span className="font-medium text-foreground">` to make it pop against muted meta text

### Badge (`components/ui/badge.tsx`)
- Add two new variants: `habit-build` (green bg/text) and `habit-break` (red bg/text)
- Use these variants in `HabitCard` instead of `default` / `destructive`

### Progress bar (`components/ui/progress.tsx`)
- Indicator fill: change from `bg-primary` (already gold after token swap) — no change needed if token is wired correctly. Verify the indicator uses `bg-primary`.

### GoalProgress (`GoalProgress.tsx`)
- Goal name: apply `font-heading text-xl font-normal` (Cormorant Garamond)
- Progress bar inherits gold via `--primary` token

### Login page (`routes/login.tsx`)
- Full-bleed dark background (`bg-background`)
- Centered card: `max-w-sm`, `bg-card border border-border rounded-xl p-10`
- Logo above form: "Ritual" in `font-heading text-3xl tracking-[0.28em] uppercase text-primary text-center`
- Tagline: "Build the discipline that defines you." in `text-sm text-muted-foreground text-center`
- Input focus: inherits gold ring via `--ring` token

### Register page (`routes/register.tsx`)
- Same card treatment as login
- Same "Ritual" wordmark above form

### Page routes (habits, goals, dashboard)
- Page `<h1>` elements: add `font-heading text-4xl font-normal` class
- Container divs: update `max-w-4xl` → `max-w-5xl`, `px-6` → `px-8`

---

## 6. Files Changed

| File | Change type |
|---|---|
| `frontend/package.json` | Add `@fontsource-variable/cormorant-garamond` |
| `frontend/src/index.css` | Replace all color tokens, add Cormorant Garamond import, set `--font-heading` |
| `frontend/src/components/Nav.tsx` | Wordmark, separator, active link style, height, padding |
| `frontend/src/components/HabitCard.tsx` | Left border accent, button variants, streak highlight |
| `frontend/src/components/ui/badge.tsx` | Add `habit-build` and `habit-break` variants |
| `frontend/src/components/GoalProgress.tsx` | Serif goal name |
| `frontend/src/routes/login.tsx` | Full-bleed card layout, wordmark, tagline |
| `frontend/src/routes/register.tsx` | Same as login |
| `frontend/src/routes/habits.index.tsx` | Serif h1, updated container |
| `frontend/src/routes/goals.index.tsx` | Serif h1, updated container, gold new-goal button |
| `frontend/src/routes/index.tsx` (dashboard) | Serif heading, updated container |
| `frontend/src/routes/habits.$habitId.tsx` | Serif habit name h1 |

---

## 7. Out of Scope

- No copy changes — all button labels, empty states, and page descriptions stay as-is
- No backend changes
- No new features
- No light mode (dark is the only theme)
- No animation or transition additions beyond what exists
