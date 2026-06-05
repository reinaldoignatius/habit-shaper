import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { trpcServer } from "@hono/trpc-server";
import { appRouter } from "./trpc/router.js";
import { createContext } from "./trpc/trpc.js";
import { env } from "./env.js";

const app = new Hono();

app.use("*", cors({ origin: env.CORS_ORIGIN, credentials: true }));

app.get("/health", (c) => c.json({ ok: true }));

app.use(
  "/trpc/*",
  trpcServer({
    router: appRouter,
    createContext: (opts, _c) => createContext(opts) as unknown as Record<string, unknown>,
  }),
);

serve({ fetch: app.fetch, port: env.BACKEND_PORT }, (info) => {
  console.log(`[server] listening on :${info.port}`);
});
