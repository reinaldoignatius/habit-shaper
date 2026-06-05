import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, like, or, asc, desc, sql } from "drizzle-orm";
import { router, protectedProcedure } from "../trpc/trpc.js";
import { habits, goals } from "../db/schema.js";

const goalInput = z.object({
  habitId: z.number(),
  title: z.string().min(1).max(255),
  targetType: z.enum(["streak", "count"]),
  targetValue: z.number().int().positive(),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

async function requireOwnHabit(ctx: any, habitId: number) {
  const [habit] = await ctx.db.select({ id: habits.id }).from(habits).where(and(eq(habits.id, habitId), eq(habits.userId, ctx.userId)));
  if (!habit) throw new TRPCError({ code: "NOT_FOUND" });
}

async function requireOwnGoal(ctx: any, goalId: number) {
  const [row] = await ctx.db.select({ goalId: goals.id, userId: habits.userId }).from(goals).innerJoin(habits, eq(goals.habitId, habits.id)).where(eq(goals.id, goalId));
  if (!row || row.userId !== ctx.userId) throw new TRPCError({ code: "NOT_FOUND" });
}

function toDate(s: string): Date {
  return new Date(`${s}T00:00:00Z`);
}

export const goalsRouter = router({
  list: protectedProcedure
    .input(z.object({
      page: z.number().int().min(0).default(0),
      pageSize: z.number().int().min(1).max(100).default(10),
      search: z.string().max(255).optional(),
      filter: z.enum(["all", "streak", "count"]).default("all"),
      sort: z.enum(["date_asc", "title_asc", "value_desc"]).default("date_asc"),
    }).optional())
    .query(async ({ ctx, input }) => {
      const page = input?.page ?? 0;
      const pageSize = input?.pageSize ?? 10;
      const search = input?.search;
      const filter = input?.filter ?? "all";
      const sort = input?.sort ?? "date_asc";

      const conditions = and(
        eq(habits.userId, ctx.userId),
        search
          ? or(
              like(goals.title, `%${search}%`),
              like(habits.name, `%${search}%`),
            )
          : undefined,
        filter !== "all" ? eq(goals.targetType, filter as "streak" | "count") : undefined,
      );

      const orderByClause =
        sort === "title_asc" ? asc(goals.title) :
        sort === "value_desc" ? desc(goals.targetValue) :
        asc(goals.targetDate);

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
        })
        .from(goals)
        .innerJoin(habits, eq(goals.habitId, habits.id))
        .where(conditions)
        .orderBy(orderByClause)
        .limit(pageSize)
        .offset(page * pageSize);

      return { items, total: Number(total) };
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
