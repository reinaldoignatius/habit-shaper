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

  // --- Build habits ---
  const buildDefs = [
    { name: "Meditate", missed: [5, 12] },
    { name: "Exercise", missed: [3, 8, 9] },
    { name: "Read", missed: [1] },
  ];
  for (const def of buildDefs) {
    const [hr] = await db.insert(habits).values({ userId, name: def.name, type: "build" });
    const habitId = hr.insertId;
    for (let i = 0; i < 30; i++) {
      if (def.missed.includes(i)) continue;
      await db.insert(habitLogs).values({ habitId, loggedDate: new Date(addDays(today, -i) + "T00:00:00Z") });
    }
    await db.insert(goals).values({
      habitId,
      title: `${def.name} 14-day streak`,
      targetType: "streak",
      targetValue: 14,
      targetDate: new Date(addDays(today, 30) + "T00:00:00Z"),
    });
    await db.insert(goals).values({
      habitId,
      title: `${def.name} 20 times this month`,
      targetType: "count",
      targetValue: 20,
      periodStart: new Date(addDays(today, -29) + "T00:00:00Z"),
      targetDate: new Date(addDays(today, 1) + "T00:00:00Z"),
    });
  }

  // --- Break habits (logs = relapses) ---
  const breakDefs = [
    { name: "Doomscrolling", relapses: [4, 11] },
    { name: "Junk Food", relapses: [7] },
  ];
  for (const def of breakDefs) {
    const [hr] = await db.insert(habits).values({ userId, name: def.name, type: "break" });
    const habitId = hr.insertId;
    for (const r of def.relapses) {
      await db.insert(habitLogs).values({ habitId, loggedDate: new Date(addDays(today, -r) + "T00:00:00Z") });
    }
    await db.insert(goals).values({
      habitId,
      title: `${def.name}: stay clean 10 days`,
      targetType: "streak",
      targetValue: 10,
      periodStart: new Date(addDays(today, -29) + "T00:00:00Z"),
      targetDate: new Date(addDays(today, 20) + "T00:00:00Z"),
    });
    await db.insert(goals).values({
      habitId,
      title: `${def.name}: max 3 relapses this month`,
      targetType: "count",
      targetValue: 3,
      periodStart: new Date(addDays(today, -29) + "T00:00:00Z"),
      targetDate: new Date(addDays(today, 1) + "T00:00:00Z"),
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
