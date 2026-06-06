import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { router, publicProcedure, protectedProcedure } from "../trpc/trpc.js";
import { users } from "../db/schema.js";
import { hashPassword, verifyPassword, signToken, sessionCookie, clearedSessionCookie } from "../lib/auth.js";
import { env } from "../env.js";

const credentials = z.object({ email: z.string().email(), password: z.string().min(8).max(128) });

function setSession(resHeaders: Headers, userId: number) {
  const token = signToken({ userId }, env.JWT_SECRET, env.SESSION_TTL_DAYS);
  resHeaders.append("set-cookie", sessionCookie(token, env.SESSION_TTL_DAYS));
}

export const authRouter = router({
  register: publicProcedure.input(credentials).mutation(async ({ ctx, input }) => {
    const existing = await ctx.db.select({ id: users.id }).from(users).where(eq(users.email, input.email));
    if (existing.length > 0) throw new TRPCError({ code: "CONFLICT", message: "Email already registered" });
    const passwordHash = await hashPassword(input.password);
    const [result] = await ctx.db.insert(users).values({ email: input.email, passwordHash });
    const userId = result.insertId;
    setSession(ctx.resHeaders, userId);
    return { user: { id: userId, email: input.email } };
  }),

  login: publicProcedure.input(credentials).mutation(async ({ ctx, input }) => {
    const [user] = await ctx.db.select().from(users).where(eq(users.email, input.email));
    if (!user || !(await verifyPassword(input.password, user.passwordHash)))
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid email or password" });
    setSession(ctx.resHeaders, user.id);
    return { user: { id: user.id, email: user.email } };
  }),

  me: protectedProcedure.query(async ({ ctx }) => {
    const [user] = await ctx.db.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, ctx.userId));
    if (!user) throw new TRPCError({ code: "UNAUTHORIZED" });
    return { user };
  }),

  logout: publicProcedure.mutation(({ ctx }) => {
    ctx.resHeaders.append("set-cookie", clearedSessionCookie());
    return;
  }),
});
