import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { router, protectedProcedure } from "../trpc/trpc.js";
import { habits, habitLogs } from "../db/schema.js";

export const habitLogsRouter = router({
  toggle: protectedProcedure
    .input(z.object({ habitId: z.number(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
    .mutation(async ({ ctx, input }) => {
      const today = new Date().toISOString().slice(0, 10);
      if (input.date > today)
        throw new TRPCError({ code: "BAD_REQUEST", message: "Cannot log a future date" });
      const [habit] = await ctx.db.select({ id: habits.id }).from(habits).where(and(eq(habits.id, input.habitId), eq(habits.userId, ctx.userId)));
      if (!habit) throw new TRPCError({ code: "NOT_FOUND" });
      const dateObj = new Date(input.date + "T00:00:00Z");
      const existing = await ctx.db.select({ id: habitLogs.id }).from(habitLogs).where(and(eq(habitLogs.habitId, input.habitId), eq(habitLogs.loggedDate, dateObj)));
      if (existing.length > 0) {
        await ctx.db.delete(habitLogs).where(eq(habitLogs.id, existing[0].id));
        return { logged: false };
      }
      await ctx.db.insert(habitLogs).values({ habitId: input.habitId, loggedDate: dateObj });
      return { logged: true };
    }),
});
