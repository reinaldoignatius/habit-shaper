import { router } from "./trpc.js";
import { authRouter } from "../routers/auth.js";
import { habitsRouter } from "../routers/habits.js";
import { habitLogsRouter } from "../routers/habitLogs.js";
import { goalsRouter } from "../routers/goals.js";

export const appRouter = router({
  auth: authRouter,
  habits: habitsRouter,
  habitLogs: habitLogsRouter,
  goals: goalsRouter,
});

export type AppRouter = typeof appRouter;
