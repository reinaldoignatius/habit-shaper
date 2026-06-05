import { initTRPC, TRPCError } from "@trpc/server";
import type { FetchCreateContextFnOptions } from "@trpc/server/adapters/fetch";
import { db } from "../db/client.js";
import { env } from "../env.js";
import {
  readSessionCookie,
  verifyToken,
  signToken,
  sessionCookie,
} from "../lib/auth.js";

export interface Context {
  db: typeof db;
  userId: number | null;
  /** Cookies to attach to the response (Set-Cookie values). */
  resHeaders: Headers;
}

export function createContext(opts: FetchCreateContextFnOptions): Context {
  const cookie = opts.req.headers.get("cookie");
  const token = readSessionCookie(cookie);
  const payload = token ? verifyToken(token, env.JWT_SECRET) : null;
  return {
    db,
    userId: payload?.userId ?? null,
    resHeaders: opts.resHeaders,
  };
}

const t = initTRPC.context<Context>().create();

export const router = t.router;
export const publicProcedure = t.procedure;

/** Requires a valid session. Slides the cookie expiry on every call. */
export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (ctx.userId === null) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  // Sliding session: reissue cookie so an open tab never silently expires.
  const fresh = signToken({ userId: ctx.userId }, env.JWT_SECRET, env.SESSION_TTL_DAYS);
  ctx.resHeaders.append("set-cookie", sessionCookie(fresh, env.SESSION_TTL_DAYS));
  return next({ ctx: { ...ctx, userId: ctx.userId } });
});
