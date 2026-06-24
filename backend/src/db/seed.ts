import { eq } from "drizzle-orm";
import { db, pool } from "./client.js";
import { users, habits, habitLogs, goals, quotes } from "./schema.js";
import { hashPassword } from "../lib/auth.js";
import { addDays } from "../lib/stats.js";

const DEMO_EMAIL = "demo@example.com";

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
  const d = (offset: number): string => addDays(today, offset);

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

  await seedQuotes();

  console.log("[seed] demo data created for", DEMO_EMAIL);
}

import { fileURLToPath } from "url";
const isMain = fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  seed()
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[seed] failed", err);
      process.exit(1);
    });
}
