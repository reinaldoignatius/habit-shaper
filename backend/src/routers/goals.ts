import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, eq, like, or, isNull, isNotNull, asc, desc, sql } from "drizzle-orm";
import { router, protectedProcedure } from "../trpc/trpc.js";
import { habits, goals, habitLogs } from "../db/schema.js";
import { resolveGoalProgress } from "../lib/goalCompute.js";
import type { Context } from "../trpc/trpc.js";

const goalInput = z.object({
  habitId: z.number(),
  title: z.string().min(1).max(255),
  targetType: z.enum(["streak", "count"]),
  targetValue: z.number().int().positive(),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

async function requireOwnHabit(ctx: Context & { userId: number }, habitId: number) {
  const [habit] = await ctx.db.select({ id: habits.id }).from(habits).where(and(eq(habits.id, habitId), eq(habits.userId, ctx.userId)));
  if (!habit) throw new TRPCError({ code: "NOT_FOUND" });
}

async function requireOwnGoal(ctx: Context & { userId: number }, goalId: number) {
  const [row] = await ctx.db.select({ goalId: goals.id, userId: habits.userId }).from(goals).innerJoin(habits, eq(goals.habitId, habits.id)).where(eq(goals.id, goalId));
  if (!row || row.userId !== ctx.userId) throw new TRPCError({ code: "NOT_FOUND" });
}

function toDate(s: string): Date {
  return new Date(`${s}T00:00:00Z`);
}

export const goalsRouter = router({
  list: protectedProcedure
    .input(z.object({
      today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      page: z.number().int().min(0).default(0),
      pageSize: z.number().int().min(1).max(100).default(10),
      search: z.string().max(255).optional(),
      status: z.enum(["all", "active", "upcoming", "past"]).default("all"),
      type: z.enum(["all", "streak", "count"]).default("all"),
      sortBy: z.enum(["date", "title", "value"]).default("date"),
      sortDir: z.enum(["asc", "desc"]).default("asc"),
      habitId: z.number().optional(),
    }).optional())
    .query(async ({ ctx, input }) => {
      const page = input?.page ?? 0;
      const pageSize = input?.pageSize ?? 10;
      const search = input?.search;
      const status = input?.status ?? "all";
      const type = input?.type ?? "all";
      const sortBy = input?.sortBy ?? "date";
      const sortDir = input?.sortDir ?? "asc";
      const today = input?.today ?? new Date().toISOString().slice(0, 10);

      const statusCondition = (() => {
        if (status === "active") return and(
          isNull(goals.achievedAt),
          sql`${goals.targetDate} >= ${today}`,
          or(eq(goals.targetType, "streak"), and(isNotNull(goals.periodStart), sql`${goals.periodStart} <= ${today}`)),
        );
        if (status === "upcoming") return and(
          isNull(goals.achievedAt),
          eq(goals.targetType, "count"),
          sql`${goals.periodStart} > ${today}`,
        );
        if (status === "past") return or(
          isNotNull(goals.achievedAt),
          sql`${goals.targetDate} < ${today}`,
        );
        return undefined;
      })();

      const conditions = and(
        eq(habits.userId, ctx.userId),
        search
          ? or(like(goals.title, `%${search}%`), like(habits.name, `%${search}%`))
          : undefined,
        type !== "all" ? eq(goals.targetType, type as "streak" | "count") : undefined,
        statusCondition,
        input?.habitId ? eq(goals.habitId, input.habitId) : undefined,
      );

      const orderByClause =
        sortBy === "title" ? (sortDir === "asc" ? asc(goals.title) : desc(goals.title)) :
        sortBy === "value" ? (sortDir === "asc" ? asc(goals.targetValue) : desc(goals.targetValue)) :
        (sortDir === "asc" ? asc(goals.targetDate) : desc(goals.targetDate));

      const [{ total }] = await ctx.db
        .select({ total: sql<number>`count(*)` })
        .from(goals)
        .innerJoin(habits, eq(goals.habitId, habits.id))
        .where(conditions);

      const items = await ctx.db
        .select({
          id: goals.id,
          habitId: goals.habitId,
          title: goals.title,
          targetType: goals.targetType,
          targetValue: goals.targetValue,
          targetDate: goals.targetDate,
          periodStart: goals.periodStart,
          achievedAt: goals.achievedAt,
          createdAt: goals.createdAt,
          updatedAt: goals.updatedAt,
          habitType: habits.type,
          habitCreatedAt: habits.createdAt,
        })
        .from(goals)
        .innerJoin(habits, eq(goals.habitId, habits.id))
        .where(conditions)
        .orderBy(orderByClause)
        .limit(pageSize)
        .offset(page * pageSize);

      const itemsWithProgress = await Promise.all(items.map(async (g) => {
        let logDates: string[];
        if (g.targetType === "streak" && g.habitType === "break") {
          const td = new Date(g.targetDate).toISOString().slice(0, 10);
          const [row] = await ctx.db
            .select({ d: sql<string | null>`MAX(${habitLogs.loggedDate})` })
            .from(habitLogs)
            .where(and(eq(habitLogs.habitId, g.habitId), sql`${habitLogs.loggedDate} <= ${td}`));
          const val = row?.d;
          const lastRelapse = val
            ? (typeof val === "string" ? val.slice(0, 10) : new Date(val as unknown as Date).toISOString().slice(0, 10))
            : null;
          logDates = lastRelapse ? [lastRelapse] : [];
        } else {
          const ps = g.periodStart ? new Date(g.periodStart).toISOString().slice(0, 10) : null;
          const td = new Date(g.targetDate).toISOString().slice(0, 10);
          const createdAt = new Date(g.habitCreatedAt).toISOString().slice(0, 10);
          const from = (g.targetType === "streak" && g.habitType === "break" ? (ps ?? createdAt) : ps) ?? "0000-01-01";
          const rows = await ctx.db
            .select({ d: habitLogs.loggedDate })
            .from(habitLogs)
            .where(and(
              eq(habitLogs.habitId, g.habitId),
              sql`${habitLogs.loggedDate} >= ${from}`,
              sql`${habitLogs.loggedDate} <= ${td}`,
            ));
          logDates = rows.map((r) =>
            typeof r.d === "string" ? r.d : new Date(r.d as Date).toISOString().slice(0, 10),
          );
        }

        const finalProgress = resolveGoalProgress(g, g.habitType, g.habitCreatedAt, logDates, today);
        return { ...g, progress: finalProgress };
      }));

      return { items: itemsWithProgress, total: Number(total) };
    }),

  listByHabit: protectedProcedure.input(z.object({ habitId: z.number() })).query(async ({ ctx, input }) => {
    await requireOwnHabit(ctx, input.habitId);
    return ctx.db.select().from(goals).where(eq(goals.habitId, input.habitId));
  }),

  getById: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      const rows = await ctx.db
        .select({
          id: goals.id,
          habitId: goals.habitId,
          habitName: habits.name,
          title: goals.title,
          targetType: goals.targetType,
          targetValue: goals.targetValue,
          targetDate: goals.targetDate,
          periodStart: goals.periodStart,
          achievedAt: goals.achievedAt,
          createdAt: goals.createdAt,
          updatedAt: goals.updatedAt,
        })
        .from(goals)
        .innerJoin(habits, eq(goals.habitId, habits.id))
        .where(and(eq(goals.id, input.id), eq(habits.userId, ctx.userId)));
      if (!rows.length) throw new TRPCError({ code: "NOT_FOUND" });
      return rows[0];
    }),

  create: protectedProcedure.input(goalInput).mutation(async ({ ctx, input }) => {
    await requireOwnHabit(ctx, input.habitId);
    if (input.targetType === "count" && !input.periodStart)
      throw new TRPCError({ code: "BAD_REQUEST", message: "count goals require periodStart" });
    if (input.periodStart && input.targetDate && input.periodStart > input.targetDate) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Period start must be on or before target date",
      });
    }
    const [res] = await ctx.db.insert(goals).values({
      habitId: input.habitId,
      title: input.title,
      targetType: input.targetType,
      targetValue: input.targetValue,
      targetDate: toDate(input.targetDate),
      periodStart: input.periodStart ? toDate(input.periodStart) : null,
    });
    const [created] = await ctx.db.select().from(goals).where(eq(goals.id, res.insertId));
    return created;
  }),

  update: protectedProcedure.input(goalInput.partial().extend({ id: z.number() })).mutation(async ({ ctx, input }) => {
    await requireOwnGoal(ctx, input.id);
    if (input.periodStart && input.targetDate && input.periodStart > input.targetDate) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Period start must be on or before target date",
      });
    }
    const { id, habitId, targetDate, periodStart, ...rest } = input;
    const updateData: Record<string, unknown> = { ...rest };
    if (targetDate !== undefined) updateData.targetDate = toDate(targetDate);
    if (periodStart !== undefined) updateData.periodStart = periodStart ? toDate(periodStart) : null;
    await ctx.db.update(goals).set(updateData).where(eq(goals.id, id));
    const [updated] = await ctx.db.select().from(goals).where(eq(goals.id, id));
    return updated;
  }),

  delete: protectedProcedure.input(z.object({ id: z.number() })).mutation(async ({ ctx, input }) => {
    await requireOwnGoal(ctx, input.id);
    await ctx.db.delete(goals).where(eq(goals.id, input.id));
    return;
  }),
});
