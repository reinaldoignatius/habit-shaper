import { router } from "./trpc.js";
import { authRouter } from "../routers/auth.js";
import { habitsRouter } from "../routers/habits.js";
import { habitLogsRouter } from "../routers/habitLogs.js";
import { goalsRouter } from "../routers/goals.js";
import { quotesRouter } from "../routers/quotes.js";

export const appRouter = router({
  auth: authRouter,
  habits: habitsRouter,
  habitLogs: habitLogsRouter,
  goals: goalsRouter,
  quotes: quotesRouter,
});

export type AppRouter = typeof appRouter;
