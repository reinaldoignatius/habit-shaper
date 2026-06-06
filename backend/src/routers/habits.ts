import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, eq, isNull, inArray, like, asc, desc, sql } from "drizzle-orm";
import { router, protectedProcedure } from "../trpc/trpc.js";
import { habits, habitLogs, goals } from "../db/schema.js";
import { buildStreak, cleanStreak, weeklyRate, monthlyRate } from "../lib/stats.js";
import { resolveGoalProgress } from "../lib/goalCompute.js";
import type { Context } from "../trpc/trpc.js";
import type { DB } from "../db/client.js";
import type { Habit, Goal } from "../db/schema.js";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function loadLogDates(db: DB, habitId: number): Promise<string[]> {
  const rows = await db.select({ d: habitLogs.loggedDate }).from(habitLogs).where(eq(habitLogs.habitId, habitId));
  return rows.map((r) => typeof r.d === "string" ? r.d : new Date(r.d as Date).toISOString().slice(0, 10));
}

async function batchLoadLogDates(db: DB, habitIds: number[]): Promise<Map<number, string[]>> {
  if (habitIds.length === 0) return new Map();
  const rows = await db
    .select({ habitId: habitLogs.habitId, d: habitLogs.loggedDate })
    .from(habitLogs)
    .where(inArray(habitLogs.habitId, habitIds));
  const map = new Map<number, string[]>(habitIds.map((id) => [id, []]));
  for (const row of rows) {
    const dateStr = typeof row.d === "string"
      ? row.d
      : new Date(row.d as Date).toISOString().slice(0, 10);
    map.get(row.habitId)!.push(dateStr);
  }
  return map;
}

async function requireOwnHabit(ctx: Context & { userId: number }, habitId: number) {
  const [habit] = await ctx.db.select().from(habits).where(and(eq(habits.id, habitId), eq(habits.userId, ctx.userId)));
  if (!habit) throw new TRPCError({ code: "NOT_FOUND" });
  return habit;
}

function computeStreak(type: "build" | "break", logs: string[], t: string): number | null {
  if (type === "build") return buildStreak(logs, t);
  const lastRelapse = logs.length > 0 ? logs.slice().sort().at(-1)! : null;
  return cleanStreak(lastRelapse, t);
}

export const habitsRouter = router({
  listTracked: protectedProcedure
    .input(z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }))
    .query(async ({ ctx, input }) => {
      const t = input.today ?? today();
      const rows = await ctx.db.select().from(habits).where(
        and(eq(habits.userId, ctx.userId), isNull(habits.archivedAt), isNull(habits.untrackedAt))
      );
      const logsByHabit = await batchLoadLogDates(ctx.db, rows.map((h) => h.id));
      return rows.map((h: Habit) => {
        const logs = logsByHabit.get(h.id) ?? [];
        return { ...h, streak: computeStreak(h.type, logs, t), weekly: weeklyRate(logs, t), monthly: monthlyRate(logs, t), loggedToday: logs.includes(t) };
      });
    }),

  getById: protectedProcedure
    .input(z.object({ id: z.number(), today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }))
    .query(async ({ ctx, input }) => {
      const habit = await requireOwnHabit(ctx, input.id);
      const logs = await loadLogDates(ctx.db, habit.id);
      const t = input.today ?? today();
      const habitGoals = await ctx.db.select().from(goals).where(eq(goals.habitId, habit.id));

      const goalsWithProgress = await Promise.all(habitGoals.map(async (g: Goal) => {
        const finalProgress = resolveGoalProgress(g, habit.type, habit.createdAt, logs, t);

        if (finalProgress.achieved && !g.achievedAt) {
          await ctx.db.update(goals).set({ achievedAt: new Date() }).where(eq(goals.id, g.id));
        } else if (!finalProgress.achieved && g.achievedAt) {
          await ctx.db.update(goals).set({ achievedAt: null }).where(eq(goals.id, g.id));
        }

        return { ...g, progress: finalProgress };
      }));

      return {
        ...habit,
        logDates: logs,
        streak: computeStreak(habit.type, logs, t),
        weekly: weeklyRate(logs, t),
        monthly: monthlyRate(logs, t),
        goals: goalsWithProgress,
      };
    }),

  create: protectedProcedure
    .input(z.object({ name: z.string().min(1).max(255), type: z.enum(["build", "break"]) }))
    .mutation(async ({ ctx, input }) => {
      const [res] = await ctx.db.insert(habits).values({ userId: ctx.userId, name: input.name, type: input.type });
      const [created] = await ctx.db.select().from(habits).where(eq(habits.id, res.insertId));
      return created;
    }),

  update: protectedProcedure
    .input(z.object({ id: z.number(), name: z.string().min(1).max(255) }))
    .mutation(async ({ ctx, input }) => {
      await requireOwnHabit(ctx, input.id);
      await ctx.db.update(habits).set({ name: input.name }).where(eq(habits.id, input.id));
      const [updated] = await ctx.db.select().from(habits).where(eq(habits.id, input.id));
      return updated;
    }),

  archive: protectedProcedure.input(z.object({ id: z.number() })).mutation(async ({ ctx, input }) => {
    await requireOwnHabit(ctx, input.id);
    await ctx.db.update(habits).set({ archivedAt: new Date() }).where(eq(habits.id, input.id));
    const [archived] = await ctx.db.select().from(habits).where(eq(habits.id, input.id));
    return archived;
  }),

  list: protectedProcedure
    .input(z.object({
      today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      page: z.number().int().min(0).default(0),
      pageSize: z.number().int().min(1).max(500).default(10),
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
      const logsByHabit = await batchLoadLogDates(ctx.db, rows.map((h) => h.id));
      const items = rows.map((h: Habit) => {
        const logs = logsByHabit.get(h.id) ?? [];
        return { ...h, streak: computeStreak(h.type, logs, t), weekly: weeklyRate(logs, t), monthly: monthlyRate(logs, t), loggedToday: logs.includes(t) };
      });

      return { items, total: Number(total) };
    }),

  untrack: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await requireOwnHabit(ctx, input.id);
      await ctx.db.update(habits).set({ untrackedAt: new Date() }).where(eq(habits.id, input.id));
    }),

  retrack: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await requireOwnHabit(ctx, input.id);
      await ctx.db.update(habits).set({ untrackedAt: null }).where(eq(habits.id, input.id));
    }),
});
