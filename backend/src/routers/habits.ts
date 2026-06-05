import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, eq, isNull } from "drizzle-orm";
import { router, protectedProcedure } from "../trpc/trpc.js";
import { habits, habitLogs, goals } from "../db/schema.js";
import { buildStreak, cleanStreak, weeklyRate, monthlyRate, goalProgress } from "../lib/stats.js";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function loadLogDates(db: any, habitId: number): Promise<string[]> {
  const rows = await db.select({ d: habitLogs.loggedDate }).from(habitLogs).where(eq(habitLogs.habitId, habitId));
  return rows.map((r: any) => typeof r.d === "string" ? r.d : new Date(r.d).toISOString().slice(0, 10));
}

async function requireOwnHabit(ctx: any, habitId: number) {
  const [habit] = await ctx.db.select().from(habits).where(and(eq(habits.id, habitId), eq(habits.userId, ctx.userId)));
  if (!habit) throw new TRPCError({ code: "NOT_FOUND" });
  return habit;
}

function computeStreak(type: "build" | "break", logs: string[], createdAt: string, t: string) {
  return type === "build" ? buildStreak(logs, t) : cleanStreak(logs, t, createdAt);
}

export const habitsRouter = router({
  list: protectedProcedure
    .input(z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).optional())
    .query(async ({ ctx, input }) => {
      const t = input?.today ?? today();
      const rows = await ctx.db.select().from(habits).where(
        and(eq(habits.userId, ctx.userId), isNull(habits.archivedAt))
      );
      return Promise.all(rows.map(async (h: any) => {
        const logs = await loadLogDates(ctx.db, h.id);
        const createdAt = new Date(h.createdAt).toISOString().slice(0, 10);
        return { ...h, streak: computeStreak(h.type, logs, createdAt, t), weekly: weeklyRate(logs, t), monthly: monthlyRate(logs, t), loggedToday: logs.includes(t) };
      }));
    }),

  getById: protectedProcedure
    .input(z.object({ id: z.number(), today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }))
    .query(async ({ ctx, input }) => {
      const habit = await requireOwnHabit(ctx, input.id);
      const logs = await loadLogDates(ctx.db, habit.id);
      const t = input.today ?? today();
      const createdAt = new Date(habit.createdAt).toISOString().slice(0, 10);
      const habitGoals = await ctx.db.select().from(goals).where(eq(goals.habitId, habit.id));
      return {
        ...habit,
        logDates: logs,
        streak: computeStreak(habit.type, logs, createdAt, t),
        weekly: weeklyRate(logs, t),
        monthly: monthlyRate(logs, t),
        goals: habitGoals.map((g: any) => {
          const ps = g.periodStart ? new Date(g.periodStart).toISOString().slice(0, 10) : null;
          const td = new Date(g.targetDate).toISOString().slice(0, 10);
          return { ...g, progress: goalProgress({ targetType: g.targetType, targetValue: g.targetValue, periodStart: ps, targetDate: td }, habit.type, logs, t) };
        }),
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
});
