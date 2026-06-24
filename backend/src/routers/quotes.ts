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
