# Daily Inspiration Quote Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a daily discipline quote to the top of the dashboard, sourced from a seeded MySQL table so new quotes can be added without code deploys.

**Architecture:** A `quotes` table seeded with ~70 curated quotes (Stoics, athletes, founders). A `publicProcedure` tRPC endpoint selects today's quote deterministically by `daysSinceEpoch % totalCount`. A `DailyQuote` component renders it at the top of the dashboard as editorial typography — no card background, Cormorant Garamond italic, separated from habits by a thin border.

**Tech Stack:** Drizzle ORM (MySQL2), tRPC v11, Hono, React + TanStack Query, Tailwind CSS, Cormorant Garamond (already installed by the luxury-rebrand work).

## Global Constraints

- Branch: `inspiration` — all commits go here; merge to `luxury-rebrand` after user approval
- Dark-only app — no light-mode styles needed
- No backend changes other than what's listed — no new env vars, no cron jobs
- `publicProcedure` for `quotes.getDaily` — not user-specific, no auth required
- Return `null` (not an error) when no quotes exist — component silently renders nothing
- `display_order` column controls cycling order — integer, starting at 1

---

### Task 1: DB Schema + Migration

**Files:**
- Modify: `backend/src/db/schema.ts`
- Create: `backend/drizzle/0003_quotes.sql` (generated — do not write by hand)

**Interfaces:**
- Produces:
  - `quotes` Drizzle table object (exported from `schema.ts`)
  - `Quote` type (exported from `schema.ts`)
  - Drizzle migration SQL at `backend/drizzle/0003_quotes.sql`

- [ ] **Step 1: Add `quotes` table to `backend/src/db/schema.ts`**

Add after the `goals` table definition and before the type exports:

```typescript
export const quotes = mysqlTable("quotes", {
  id: int("id").autoincrement().primaryKey(),
  text: varchar("text", { length: 500 }).notNull(),
  author: varchar("author", { length: 255 }).notNull(),
  displayOrder: int("display_order").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
```

Also add to the type exports at the bottom of the file:

```typescript
export type Quote = typeof quotes.$inferSelect;
```

- [ ] **Step 2: Generate the Drizzle migration**

```bash
cd backend && pnpm db:generate
```

Expected: a new file `backend/drizzle/0003_<name>.sql` is created containing:

```sql
CREATE TABLE `quotes` (
  `id` int AUTO_INCREMENT NOT NULL,
  `text` varchar(500) NOT NULL,
  `author` varchar(255) NOT NULL,
  `display_order` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `quotes_id` PRIMARY KEY(`id`)
);
```

- [ ] **Step 3: Apply migration to dev database**

```bash
cd backend && pnpm db:migrate
```

Expected output:
```
[migrate] migrations applied
```

- [ ] **Step 4: Commit**

```bash
git add backend/src/db/schema.ts backend/drizzle/
git commit -m "feat(quotes): add quotes table schema and migration"
```

---

### Task 2: Seed Quotes

**Files:**
- Modify: `backend/src/db/seed.ts`

**Interfaces:**
- Consumes: `quotes` table from `backend/src/db/schema.ts`
- Produces: 70 rows in the `quotes` table when `pnpm db:seed` is run

- [ ] **Step 1: Add `seedQuotes` to `backend/src/db/seed.ts`**

Add this import at the top alongside existing imports:

```typescript
import { quotes } from "./schema.js";
```

Add this function before the `seed()` function:

```typescript
async function seedQuotes() {
  const [existing] = await db.select({ id: quotes.id }).from(quotes).limit(1);
  if (existing) {
    console.log("[seed] quotes already exist, skipping");
    return;
  }

  const rows = [
    // Stoics — Marcus Aurelius
    { text: "You have power over your mind, not outside events. Realize this, and you will find strength.", author: "Marcus Aurelius", displayOrder: 1 },
    { text: "The impediment to action advances action. What stands in the way becomes the way.", author: "Marcus Aurelius", displayOrder: 2 },
    { text: "Waste no more time arguing about what a good man should be. Be one.", author: "Marcus Aurelius", displayOrder: 3 },
    { text: "If it is not right, do not do it; if it is not true, do not say it.", author: "Marcus Aurelius", displayOrder: 4 },
    { text: "Confine yourself to the present.", author: "Marcus Aurelius", displayOrder: 5 },
    { text: "The best revenge is to be unlike him who performed the injury.", author: "Marcus Aurelius", displayOrder: 6 },
    { text: "Never esteem anything as of advantage to you that will make you break your word or lose your self-respect.", author: "Marcus Aurelius", displayOrder: 7 },
    { text: "Accept the things to which fate binds you, and love the people with whom fate brings you together.", author: "Marcus Aurelius", displayOrder: 8 },
    // Stoics — Epictetus
    { text: "Make the best use of what is in your power, and take the rest as it happens.", author: "Epictetus", displayOrder: 9 },
    { text: "No man is free who is not master of himself.", author: "Epictetus", displayOrder: 10 },
    { text: "It's not what happens to you, but how you react to it that matters.", author: "Epictetus", displayOrder: 11 },
    { text: "First say to yourself what you would be; and then do what you have to do.", author: "Epictetus", displayOrder: 12 },
    { text: "Seek not the good in external things; seek it in yourselves.", author: "Epictetus", displayOrder: 13 },
    { text: "He is a wise man who does not grieve for the things which he has not, but rejoices for those which he has.", author: "Epictetus", displayOrder: 14 },
    // Stoics — Seneca
    { text: "Luck is what happens when preparation meets opportunity.", author: "Seneca", displayOrder: 15 },
    { text: "We suffer more in imagination than in reality.", author: "Seneca", displayOrder: 16 },
    { text: "Begin at once to live, and count each separate day as a separate life.", author: "Seneca", displayOrder: 17 },
    { text: "Difficulties strengthen the mind, as labor does the body.", author: "Seneca", displayOrder: 18 },
    { text: "He who is brave is free.", author: "Seneca", displayOrder: 19 },
    { text: "Life is long if you know how to use it.", author: "Seneca", displayOrder: 20 },
    { text: "The whole future lies in uncertainty: live immediately.", author: "Seneca", displayOrder: 21 },
    { text: "Associate with people who are likely to improve you.", author: "Seneca", displayOrder: 22 },
    // Philosophers
    { text: "We are what we repeatedly do. Excellence, then, is not an act, but a habit.", author: "Aristotle", displayOrder: 23 },
    { text: "It does not matter how slowly you go as long as you do not stop.", author: "Confucius", displayOrder: 24 },
    { text: "Our greatest glory is not in never falling, but in rising every time we fall.", author: "Confucius", displayOrder: 25 },
    { text: "Man conquers the world by conquering himself.", author: "Zeno of Citium", displayOrder: 26 },
    // Athletes — Muhammad Ali
    { text: "I hated every minute of training, but I said, don't quit. Suffer now and live the rest of your life as a champion.", author: "Muhammad Ali", displayOrder: 27 },
    { text: "Champions aren't made in gyms. Champions are made from something they have deep inside them — a desire, a dream, a vision.", author: "Muhammad Ali", displayOrder: 28 },
    { text: "Impossible is just a big word thrown around by small men who find it easier to live in the world they've been given than to explore the power they have to change it.", author: "Muhammad Ali", displayOrder: 29 },
    { text: "Float like a butterfly, sting like a bee.", author: "Muhammad Ali", displayOrder: 30 },
    // Athletes — Kobe Bryant
    { text: "Everything negative — pressure, challenges — is all an opportunity for me to rise.", author: "Kobe Bryant", displayOrder: 31 },
    { text: "I can't relate to lazy people. We don't speak the same language.", author: "Kobe Bryant", displayOrder: 32 },
    { text: "The moment you give up is the moment you let someone else win.", author: "Kobe Bryant", displayOrder: 33 },
    { text: "Great things come from hard work and perseverance. No excuses.", author: "Kobe Bryant", displayOrder: 34 },
    // Athletes — Michael Jordan
    { text: "I've failed over and over and over again in my life. And that is why I succeed.", author: "Michael Jordan", displayOrder: 35 },
    { text: "Some people want it to happen, some wish it would happen, others make it happen.", author: "Michael Jordan", displayOrder: 36 },
    { text: "If you're trying to achieve, there will be roadblocks. But obstacles don't have to stop you.", author: "Michael Jordan", displayOrder: 37 },
    // Athletes — Eliud Kipchoge
    { text: "No human is limited.", author: "Eliud Kipchoge", displayOrder: 38 },
    { text: "Only the disciplined ones in life are free. If you are undisciplined, you are a slave to your moods and your passions.", author: "Eliud Kipchoge", displayOrder: 39 },
    // Athletes — David Goggins
    { text: "Don't stop when you're tired. Stop when you're done.", author: "David Goggins", displayOrder: 40 },
    { text: "You are in danger of living a life so comfortable and soft that you will die without ever realizing your true potential.", author: "David Goggins", displayOrder: 41 },
    // Athletes — Bruce Lee
    { text: "I fear not the man who has practiced 10,000 kicks once, but I fear the man who has practiced one kick 10,000 times.", author: "Bruce Lee", displayOrder: 42 },
    { text: "Do not pray for an easy life; pray for the strength to endure a difficult one.", author: "Bruce Lee", displayOrder: 43 },
    { text: "Absorb what is useful, discard what is not, add what is uniquely your own.", author: "Bruce Lee", displayOrder: 44 },
    { text: "The successful warrior is the average man, with laser-like focus.", author: "Bruce Lee", displayOrder: 45 },
    // Athletes — John Wooden
    { text: "Make each day your masterpiece.", author: "John Wooden", displayOrder: 46 },
    { text: "Be quick, but don't hurry.", author: "John Wooden", displayOrder: 47 },
    { text: "If you're not making mistakes, then you're not doing anything.", author: "John Wooden", displayOrder: 48 },
    // Athletes — Wayne Gretzky
    { text: "You miss 100% of the shots you don't take.", author: "Wayne Gretzky", displayOrder: 49 },
    // Athletes — Steve Prefontaine
    { text: "To give anything less than your best is to sacrifice the gift.", author: "Steve Prefontaine", displayOrder: 50 },
    // Founders — Steve Jobs
    { text: "The only way to do great work is to love what you do.", author: "Steve Jobs", displayOrder: 51 },
    { text: "Your time is limited, so don't waste it living someone else's life.", author: "Steve Jobs", displayOrder: 52 },
    { text: "I'm convinced that about half of what separates successful entrepreneurs from the non-successful ones is pure perseverance.", author: "Steve Jobs", displayOrder: 53 },
    { text: "Stay hungry, stay foolish.", author: "Steve Jobs", displayOrder: 54 },
    // Founders — Warren Buffett
    { text: "The difference between successful people and really successful people is that really successful people say no to almost everything.", author: "Warren Buffett", displayOrder: 55 },
    { text: "Someone is sitting in the shade today because someone planted a tree a long time ago.", author: "Warren Buffett", displayOrder: 56 },
    { text: "The most important investment you can make is in yourself.", author: "Warren Buffett", displayOrder: 57 },
    { text: "Chains of habit are too light to be felt until they are too heavy to be broken.", author: "Warren Buffett", displayOrder: 58 },
    // Founders — Jeff Bezos
    { text: "In the end, we are our choices.", author: "Jeff Bezos", displayOrder: 59 },
    { text: "Your brand is what other people say about you when you're not in the room.", author: "Jeff Bezos", displayOrder: 60 },
    // Founders — Naval Ravikant
    { text: "Desire is a contract you make with yourself to be unhappy until you get what you want.", author: "Naval Ravikant", displayOrder: 61 },
    { text: "All the returns in life, whether in wealth, relationships, or knowledge, come from compound interest.", author: "Naval Ravikant", displayOrder: 62 },
    { text: "The most important skill for getting rich is becoming a perpetual learner.", author: "Naval Ravikant", displayOrder: 63 },
    // Founders — Jocko Willink
    { text: "Discipline equals freedom.", author: "Jocko Willink", displayOrder: 64 },
    { text: "Don't expect to be motivated every day to get out there and make things happen. You won't be. Don't count on motivation. Count on discipline.", author: "Jocko Willink", displayOrder: 65 },
    // Founders — James Clear
    { text: "You do not rise to the level of your goals. You fall to the level of your systems.", author: "James Clear", displayOrder: 66 },
    { text: "Every action you take is a vote for the type of person you wish to become.", author: "James Clear", displayOrder: 67 },
    { text: "Success is the product of daily habits — not once-in-a-lifetime transformations.", author: "James Clear", displayOrder: 68 },
    // Benjamin Franklin
    { text: "Energy and persistence conquer all things.", author: "Benjamin Franklin", displayOrder: 69 },
    { text: "Lost time is never found again.", author: "Benjamin Franklin", displayOrder: 70 },
    { text: "Well done is better than well said.", author: "Benjamin Franklin", displayOrder: 71 },
  ];

  await db.insert(quotes).values(rows);
  console.log(`[seed] ${rows.length} quotes inserted`);
}
```

- [ ] **Step 2: Call `seedQuotes()` at the end of the `seed()` function**

Inside `seed()`, before `console.log("[seed] demo data created...")`, add:

```typescript
await seedQuotes();
```

- [ ] **Step 3: Run seed in dev environment**

```bash
cd backend && pnpm db:seed
```

Expected output includes:
```
[seed] 71 quotes inserted
```

(Or `[seed] quotes already exist, skipping` if run again.)

- [ ] **Step 4: Commit**

```bash
git add backend/src/db/seed.ts
git commit -m "feat(quotes): seed 71 curated discipline quotes"
```

---

### Task 3: Backend Router + Integration Test

**Files:**
- Create: `backend/src/routers/quotes.ts`
- Modify: `backend/src/trpc/router.ts`
- Modify: `backend/src/__tests__/routers.test.ts`

**Interfaces:**
- Consumes:
  - `quotes` table from `backend/src/db/schema.ts`
  - `publicProcedure`, `router` from `backend/src/trpc/trpc.ts`
- Produces:
  - `quotesRouter` exported from `backend/src/routers/quotes.ts`
  - `quotes.getDaily` procedure → `{ text: string, author: string } | null`

- [ ] **Step 1: Write failing integration test**

In `backend/src/__tests__/routers.test.ts`, add these imports at the top of the file:

```typescript
import { db } from "../db/client.js";
import { quotes } from "../db/schema.js";
import { eq } from "drizzle-orm";
```

Add a new `maybe` block after the existing `maybe("router integration", ...)` block:

```typescript
maybe("quotes router", () => {
  let testQuoteId: number;

  beforeAll(async () => {
    const [res] = await db.insert(quotes).values({
      text: "Discipline equals freedom.",
      author: "Jocko Willink",
      displayOrder: 9999,
    });
    testQuoteId = res.insertId;
  });

  afterAll(async () => {
    await db.delete(quotes).where(eq(quotes.id, testQuoteId));
  });

  it("returns a daily quote with text and author", async () => {
    const { caller: c } = caller();
    const quote = await c.quotes.getDaily();
    expect(quote).not.toBeNull();
    expect(typeof quote!.text).toBe("string");
    expect(quote!.text.length).toBeGreaterThan(0);
    expect(typeof quote!.author).toBe("string");
    expect(quote!.author.length).toBeGreaterThan(0);
  });

  it("returns null when no quotes exist", async () => {
    // Delete the test quote temporarily
    await db.delete(quotes).where(eq(quotes.id, testQuoteId));
    const { caller: c } = caller();
    const quote = await c.quotes.getDaily();
    expect(quote).toBeNull();
    // Re-insert for afterAll cleanup
    const [res] = await db.insert(quotes).values({
      text: "Discipline equals freedom.",
      author: "Jocko Willink",
      displayOrder: 9999,
    });
    testQuoteId = res.insertId;
  });
});
```

- [ ] **Step 2: Run tests to confirm they fail**

```bash
cd backend && TEST_DB_URL=1 pnpm test
```

Expected: tests in `quotes router` block fail with `c.quotes is not a function` or similar.

- [ ] **Step 3: Create `backend/src/routers/quotes.ts`**

```typescript
import { sql } from "drizzle-orm";
import { router, publicProcedure } from "../trpc/trpc.js";
import { quotes } from "../db/schema.js";

export const quotesRouter = router({
  getDaily: publicProcedure.query(async ({ ctx }) => {
    const [countRow] = await ctx.db
      .select({ total: sql<number>`COUNT(*)` })
      .from(quotes);

    const total = Number(countRow.total);
    if (total === 0) return null;

    const daysSinceEpoch = Math.floor(Date.now() / 86_400_000);
    const offset = daysSinceEpoch % total;

    const [quote] = await ctx.db
      .select({ text: quotes.text, author: quotes.author })
      .from(quotes)
      .orderBy(quotes.displayOrder)
      .limit(1)
      .offset(offset);

    return quote ?? null;
  }),
});
```

- [ ] **Step 4: Wire `quotesRouter` into `backend/src/trpc/router.ts`**

Add the import:

```typescript
import { quotesRouter } from "../routers/quotes.js";
```

Add to the `appRouter` object:

```typescript
quotes: quotesRouter,
```

Full file after changes:

```typescript
import { router } from "./trpc.js";
import { authRouter } from "../routers/auth.js";
import { habitsRouter } from "../routers/habits.js";
import { habitLogsRouter } from "../routers/habitLogs.js";
import { goalsRouter } from "../routers/goals.js";
import { quotesRouter } from "../routers/quotes.js";

export const appRouter = router({
  auth: authRouter,
  habits: habitsRouter,
  habitLogs: habitLogsRouter,
  goals: goalsRouter,
  quotes: quotesRouter,
});

export type AppRouter = typeof appRouter;
```

- [ ] **Step 5: Run tests to confirm they pass**

```bash
cd backend && TEST_DB_URL=1 pnpm test
```

Expected: all tests pass including the `quotes router` block.

- [ ] **Step 6: Commit**

```bash
git add backend/src/routers/quotes.ts backend/src/trpc/router.ts backend/src/__tests__/routers.test.ts
git commit -m "feat(quotes): add getDaily tRPC procedure with integration tests"
```

---

### Task 4: Frontend DailyQuote Component + Dashboard Integration

**Files:**
- Create: `frontend/src/components/DailyQuote.tsx`
- Modify: `frontend/src/routes/index.tsx`

**Interfaces:**
- Consumes: `trpc.quotes.getDaily` → `{ text: string, author: string } | null`
- Produces: `<DailyQuote />` React component rendered above habit sections

- [ ] **Step 1: Create `frontend/src/components/DailyQuote.tsx`**

```tsx
import { trpc } from "@/lib/trpc";

export function DailyQuote() {
  const { data, isLoading } = trpc.quotes.getDaily.useQuery();

  if (isLoading) {
    return (
      <div className="border-b border-border pb-8 mb-8 space-y-3">
        <div className="h-7 bg-muted rounded w-3/4 animate-pulse" />
        <div className="h-7 bg-muted rounded w-1/2 animate-pulse" />
        <div className="h-4 bg-muted rounded w-1/4 animate-pulse mt-3" />
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="border-b border-border pb-8 mb-8">
      <p className="font-heading text-2xl font-normal italic text-foreground leading-snug">
        "{data.text}"
      </p>
      <p className="text-sm text-muted-foreground tracking-widest uppercase mt-3">
        — {data.author}
      </p>
    </div>
  );
}
```

- [ ] **Step 2: Add `<DailyQuote />` to the top of `frontend/src/routes/index.tsx`**

Add the import:

```typescript
import { DailyQuote } from "@/components/DailyQuote";
```

In the `Dashboard` component, add `<DailyQuote />` as the first child of the outer `div`. The early-return for empty/loading habits state stays untouched — `DailyQuote` is independent.

The `Dashboard` function's return should become:

```tsx
return (
  <div className="space-y-8">
    <DailyQuote />
    <section>
      <h2 className="text-lg font-semibold mb-3">Building</h2>
      <div className="space-y-3">
        {build.map((h) => (
          <HabitCard key={h.id} habit={h} today={today} loggedToday={h.loggedToday} />
        ))}
      </div>
    </section>
    <section>
      <h2 className="text-lg font-semibold mb-3">Breaking</h2>
      <div className="space-y-3">
        {breaks.map((h) => (
          <HabitCard key={h.id} habit={h} today={today} loggedToday={h.loggedToday} />
        ))}
      </div>
    </section>
  </div>
);
```

- [ ] **Step 3: Verify in browser**

Start the dev stack:

```bash
cd /path/to/repo && pnpm dev
```

Open `http://localhost:5173`. With a logged-in session:
- [ ] Quote appears above "Building" / "Breaking" sections
- [ ] Text renders in Cormorant Garamond italic
- [ ] Attribution renders in small uppercase muted text
- [ ] A thin border separates the quote from the habit sections
- [ ] Refreshing the page shows the same quote (deterministic)
- [ ] Loading skeleton shows briefly on first load

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/DailyQuote.tsx frontend/src/routes/index.tsx
git commit -m "feat(quotes): add DailyQuote component to dashboard"
```
