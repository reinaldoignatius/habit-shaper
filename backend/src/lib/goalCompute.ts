import { goalProgress, GoalProgressResult } from "./stats.js";

function toDateStr(d: Date | string): string {
  return typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10);
}

export function resolveGoalProgress(
  goal: {
    targetType: "streak" | "count";
    targetValue: number;
    periodStart: Date | string | null;
    targetDate: Date | string;
  },
  habitType: "build" | "break",
  habitCreatedAt: Date | string,
  logDates: string[],
  today: string,
): GoalProgressResult {
  const ps = goal.periodStart ? toDateStr(goal.periodStart) : null;
  const td = toDateStr(goal.targetDate);
  const createdAt = toDateStr(habitCreatedAt);

  const effectivePeriodStart =
    goal.targetType === "streak" && habitType === "break" ? (ps ?? createdAt) : ps;

  const finalized = today > td;
  const effectiveToday = finalized ? td : today;

  const progress = goalProgress(
    { targetType: goal.targetType, targetValue: goal.targetValue, periodStart: effectivePeriodStart, targetDate: td },
    habitType,
    logDates,
    effectiveToday,
  );

  const finalStatus = finalized && progress.status === "on_track" ? "failed" : progress.status;
  return { ...progress, status: finalStatus, achieved: finalStatus === "achieved" };
}
