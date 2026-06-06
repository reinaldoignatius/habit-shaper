import { eq } from "drizzle-orm";
import { db, pool } from "./client.js";
import { users, habits, habitLogs, goals } from "./schema.js";
import { hashPassword } from "../lib/auth.js";
import { addDays } from "../lib/stats.js";

const DEMO_EMAIL = "demo@example.com";

export async function seed() {
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, DEMO_EMAIL));
  if (existing) {
    console.log("[seed] demo user already exists, skipping");
    return;
  }

  const passwordHash = await hashPassword("password123");
  const [userRes] = await db.insert(users).values({ email: DEMO_EMAIL, passwordHash });
  const userId = userRes.insertId;

  const today = new Date().toISOString().slice(0, 10);
  const d = (offset: number) => new Date(addDays(today, offset) + "T00:00:00Z");

  // ─── Build habits ─────────────────────────────────────────────────────────

  // Meditate — 26-day unbroken streak
  // Goals: count goal already achieved (26 ≥ 20), streak goal on_track
  {
    const [hr] = await db.insert(habits).values({ userId, name: "Meditate", type: "build" });
    const habitId = hr.insertId;
    for (let i = 0; i <= 25; i++) {
      await db.insert(habitLogs).values({ habitId, loggedDate: d(-i) });
    }
    await db.insert(goals).values({
      habitId,
      title: "Log 20 sessions this month",
      targetType: "count",
      targetValue: 20,
      periodStart: d(-29),
      targetDate: d(1),
      achievedAt: new Date(),
    });
    await db.insert(goals).values({
      habitId,
      title: "30-day meditation streak",
      targetType: "streak",
      targetValue: 30,
      targetDate: d(30),
    });
  }

  // Exercise — 5-day streak, older logs before a gap
  // Goal: 30-day streak with deadline in 3 days → failed (impossible: need 25 more, only 4 days left)
  {
    const [hr] = await db.insert(habits).values({ userId, name: "Exercise", type: "build" });
    const habitId = hr.insertId;
    for (let i = 0; i <= 4; i++) {
      await db.insert(habitLogs).values({ habitId, loggedDate: d(-i) });
    }
    for (let i = 20; i <= 26; i++) {
      await db.insert(habitLogs).values({ habitId, loggedDate: d(-i) });
    }
    await db.insert(goals).values({
      habitId,
      title: "30-day exercise streak",
      targetType: "streak",
      targetValue: 30,
      targetDate: d(3),
    });
  }

  // Read — untracked (shows untrack/retrack feature); count goal on_track
  {
    const [hr] = await db.insert(habits).values({ userId, name: "Read", type: "build", untrackedAt: new Date() });
    const habitId = hr.insertId;
    for (const i of [0, 1, 3, 5, 6, 8, 11, 13]) {
      await db.insert(habitLogs).values({ habitId, loggedDate: d(-i) });
    }
    await db.insert(goals).values({
      habitId,
      title: "Read 30 times",
      targetType: "count",
      targetValue: 30,
      periodStart: d(-59),
      targetDate: d(30),
    });
  }

  // ─── Break habits ──────────────────────────────────────────────────────────

  // Doomscrolling — no logs ever (shows "No relapses" display)
  // Goal: 30-day streak on_track with neverRelapsed
  {
    const [hr] = await db.insert(habits).values({ userId, name: "Doomscrolling", type: "break" });
    const habitId = hr.insertId;
    await db.insert(goals).values({
      habitId,
      title: "Stay off for 30 days",
      targetType: "streak",
      targetValue: 30,
      targetDate: d(45),
    });
  }

  // Junk Food — last relapse 15 days ago (15-day clean streak)
  // Goals: streak on_track (15/21, 10 days left), count on_track (1 relapse of max 2)
  {
    const [hr] = await db.insert(habits).values({ userId, name: "Junk Food", type: "break" });
    const habitId = hr.insertId;
    await db.insert(habitLogs).values({ habitId, loggedDate: d(-15) });
    await db.insert(goals).values({
      habitId,
      title: "21 days clean",
      targetType: "streak",
      targetValue: 21,
      targetDate: d(10),
    });
    await db.insert(goals).values({
      habitId,
      title: "Max 2 relapses this month",
      targetType: "count",
      targetValue: 2,
      periodStart: d(-29),
      targetDate: d(1),
    });
  }

  // Alcohol — two relapses (20 and 5 days ago); 5-day clean streak
  // Goals: count on_track (2 of max 3), past-deadline streak goal failed
  {
    const [hr] = await db.insert(habits).values({ userId, name: "Alcohol", type: "break" });
    const habitId = hr.insertId;
    await db.insert(habitLogs).values({ habitId, loggedDate: d(-20) });
    await db.insert(habitLogs).values({ habitId, loggedDate: d(-5) });
    await db.insert(goals).values({
      habitId,
      title: "Max 3 relapses this month",
      targetType: "count",
      targetValue: 3,
      periodStart: d(-29),
      targetDate: d(1),
    });
    // Past-deadline: at effectiveToday = yesterday, streak since today-4 = 4 days, needed 14 → failed
    await db.insert(goals).values({
      habitId,
      title: "14 days clean",
      targetType: "streak",
      targetValue: 14,
      targetDate: d(-1),
    });
  }

  console.log("[seed] demo data created for", DEMO_EMAIL);
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  seed()
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[seed] failed", err);
      process.exit(1);
    });
}
