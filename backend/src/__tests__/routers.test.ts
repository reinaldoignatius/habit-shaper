import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { appRouter } from "../trpc/router.js";
import { createContext } from "../trpc/trpc.js";
import { db } from "../db/client.js";
import { quotes } from "../db/schema.js";
import { eq } from "drizzle-orm";

const RUN = !!process.env.TEST_DB_URL;
const maybe = RUN ? describe : describe.skip;

function caller(cookie?: string) {
  const resHeaders = new Headers();
  const req = new Request("http://test/trpc", { headers: cookie ? { cookie } : {} });
  const ctx = createContext({ req, resHeaders } as any);
  return { caller: appRouter.createCaller(ctx), resHeaders };
}

function sessionFrom(resHeaders: Headers): string {
  const setCookie = resHeaders.get("set-cookie")!;
  return setCookie.split(";")[0];
}

maybe("router integration", () => {
  const email = `t${Date.now()}@example.com`;
  let cookie = "";

  it("registers and sets a session cookie", async () => {
    const { caller: c, resHeaders } = caller();
    const res = await c.auth.register({ email, password: "password123" });
    expect(res.user.email).toBe(email);
    cookie = sessionFrom(resHeaders);
    expect(cookie).toContain("hs_session=");
  });

  it("rejects habit listing without a session", async () => {
    const { caller: c } = caller();
    await expect(c.habits.listTracked({})).rejects.toThrow();
  });

  it("creates a habit, toggles a log, and reflects the streak", async () => {
    const { caller: c } = caller(cookie);
    const habit = await c.habits.create({ name: "Meditate", type: "build" });
    const today = new Date().toISOString().slice(0, 10);
    const toggled = await c.habitLogs.toggle({ habitId: habit.id, date: today });
    expect(toggled.logged).toBe(true);
    const detail = await c.habits.getById({ id: habit.id });
    expect(detail.streak).toBe(1);
  });

  it("rejects toggling a future date", async () => {
    const { caller: c } = caller(cookie);
    const habit = await c.habits.create({ name: "FutureDateTest", type: "build" });
    await expect(
      c.habitLogs.toggle({ habitId: habit.id, date: "2099-12-31" })
    ).rejects.toThrow();
  });

  it("creates and lists a goal", async () => {
    const { caller: c } = caller(cookie);
    const habit = await c.habits.create({ name: "Read", type: "build" });
    const goal = await c.goals.create({ habitId: habit.id, title: "30-day streak", targetType: "streak", targetValue: 30, targetDate: "2026-12-31" });
    const result = await c.goals.list({});
    expect(result.items.some((g) => g.id === goal.id)).toBe(true);
  });

  it("accepts today param and returns habits list", async () => {
    const { caller: c } = caller(cookie);
    const result = await c.habits.listTracked({ today: "2026-01-01" });
    expect(Array.isArray(result)).toBe(true);
  });

  it("habits.list accepts sortDir param", async () => {
    const { caller: c } = caller(cookie);
    const asc = await c.habits.list({ today: "2026-01-01", sortBy: "name", sortDir: "asc" });
    const desc = await c.habits.list({ today: "2026-01-01", sortBy: "name", sortDir: "desc" });
    expect(asc.items).toBeDefined();
    expect(desc.items).toBeDefined();
  });

  it("goals.list filters by status=active", async () => {
    const { caller: c } = caller(cookie);
    const result = await c.goals.list({ status: "active", today: "2026-01-01" });
    expect(result.items).toBeDefined();
    expect(result.total).toBeGreaterThanOrEqual(0);
  });

  it("break+streak: goal stays achieved after a post-targetDate relapse is logged", async () => {
    // Regression: goals router used to query MAX(loggedDate) with no date upper
    // bound, so a relapse logged after targetDate flipped an achieved goal to failed.
    const { caller: c } = caller(cookie);
    const today = new Date().toISOString().slice(0, 10);
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    const yesterday = d.toISOString().slice(0, 10);

    const habit = await c.habits.create({ name: "No Junk Food", type: "break" });
    const goal = await c.goals.create({
      habitId: habit.id,
      title: "1-day clean streak",
      targetType: "streak",
      targetValue: 1,
      targetDate: yesterday,
      periodStart: yesterday,
    });

    // Log a relapse today — AFTER the goal's targetDate.
    await c.habitLogs.toggle({ habitId: habit.id, date: today });

    const result = await c.goals.list({ today });
    const g = result.items.find((i) => i.id === goal.id);
    expect(g?.progress.status).toBe("achieved");
    expect(g?.progress.achieved).toBe(true);
  });
});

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
