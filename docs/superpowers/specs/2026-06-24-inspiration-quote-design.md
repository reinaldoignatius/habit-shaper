# Daily Inspiration Quote — Design Spec

**Date:** 2026-06-24
**Branch:** luxury-rebrand
**Scope:** Add a daily discipline quote to the top of the dashboard

---

## Overview

Display one curated discipline quote at the top of the dashboard, above the habit lists. The quote changes once per day (UTC midnight), is the same for all users, and is sourced from a seeded database table so new quotes can be added without code deploys.

Quote voices: Stoic philosophers, elite athletes, and founders. Attribution is shown (author name only, no category badge).

---

## 1. Data Layer

### Schema — new `quotes` table

| Column | Type | Notes |
|---|---|---|
| `id` | `int PK autoincrement` | |
| `text` | `varchar(500)` | Quote body |
| `author` | `varchar(255)` | Attribution — e.g. "Marcus Aurelius" |
| `display_order` | `int` | Stable ordering for deterministic daily cycling |
| `created_at` | `timestamp defaultNow()` | |

**File:** `backend/src/db/schema.ts` — add `quotes` table and export `Quote` type.

### Migration

New Drizzle migration file for the `quotes` table.

### Seeding

`backend/src/db/seed.ts` — add `seedQuotes()` called at the end of `seed()`. Idempotent: skip if any rows already exist. Initial seed: ~60–80 hand-picked quotes from Stoics, athletes, and founders.

Adding quotes in future = plain SQL `INSERT` into the `quotes` table.

---

## 2. API Layer

**New file:** `backend/src/routers/quotes.ts`

### `quotes.getDaily` — `publicProcedure`

Input: none.
Output: `{ text: string, author: string }`

Logic:
1. `SELECT COUNT(*) FROM quotes` → `total`
2. `offset = daysSinceEpoch % total` (where `daysSinceEpoch = Math.floor(Date.now() / 86_400_000)`)
3. `SELECT text, author FROM quotes ORDER BY display_order ASC LIMIT 1 OFFSET {offset}`

Fully deterministic — same result for every call on the same UTC day. No caching or cron required.

**Wired into:** `backend/src/trpc/router.ts` as `quotes: quotesRouter`.

---

## 3. Frontend Layer

### New component: `DailyQuote.tsx`

`frontend/src/components/DailyQuote.tsx`

- Calls `trpc.quotes.getDaily.useQuery()`
- **Loading state:** two-line skeleton (quote line + author line)
- **Loaded state:** typography-only, no card background

**Visual treatment:**
- Quote text: `font-heading text-2xl font-normal italic text-foreground` (Cormorant Garamond italic)
- Attribution: `— {author}` in `text-sm text-muted-foreground tracking-widest uppercase mt-3`
- Container: `border-b border-border pb-8 mb-8` — thin separator below, before the habit sections

No card background — pure editorial typography on the dark canvas. Fits the Ritual luxury aesthetic.

### Dashboard integration

`frontend/src/routes/index.tsx` — render `<DailyQuote />` at the top of `Dashboard`, above the "Building" / "Breaking" sections. Loads independently (does not block or share state with habits query).

---

## 4. Files Changed

| File | Change |
|---|---|
| `backend/src/db/schema.ts` | Add `quotes` table + `Quote` type |
| `backend/src/db/migrations/<timestamp>_add_quotes.sql` | Drizzle migration |
| `backend/src/db/seed.ts` | Add `seedQuotes()` with ~60–80 curated quotes |
| `backend/src/routers/quotes.ts` | New router with `getDaily` procedure |
| `backend/src/trpc/router.ts` | Wire in `quotesRouter` |
| `frontend/src/components/DailyQuote.tsx` | New component |
| `frontend/src/routes/index.tsx` | Add `<DailyQuote />` at top of Dashboard |

---

## 5. Out of Scope

- No per-user quote preferences or personalization
- No quote favoriting or history
- No admin UI for managing quotes (add via SQL)
- No light mode treatment (dark-only per rebrand spec)
- No quote categories or themed daily rotations
