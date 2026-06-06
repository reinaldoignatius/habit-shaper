/** Add `days` to a YYYY-MM-DD string using UTC, returning YYYY-MM-DD. */
export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Count consecutive logged days ending on `today` (inclusive). */
export function buildStreak(logDates: string[], today: string): number {
  const set = new Set(logDates);
  let streak = 0;
  let cursor = today;
  while (set.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/** Count consecutive relapse-free days ending today. Returns null when no relapses have ever been logged. */
export function cleanStreak(lastRelapseDate: string | null, today: string): number | null {
  if (lastRelapseDate === null) return null;
  return daysAvailable(addDays(lastRelapseDate, 1), today);
}

export interface RateResult {
  completed: number;
  total: number;
  missed: number;
}

/** Monday-based ISO week start (YYYY-MM-DD) for the given date. */
export function isoWeekStart(today: string): string {
  const d = new Date(`${today}T00:00:00Z`);
  const dow = d.getUTCDay(); // 0=Sun..6=Sat
  const offset = dow === 0 ? -6 : 1 - dow; // shift back to Monday
  return addDays(today, offset);
}

export function weeklyRate(logDates: string[], today: string): RateResult {
  const start = isoWeekStart(today);
  const end = addDays(start, 6);
  const completed = logDates.filter((d) => d >= start && d <= end).length;
  const cappedEnd = today <= end ? today : end;
  const daysElapsed =
    (new Date(`${cappedEnd}T00:00:00Z`).getTime() -
      new Date(`${start}T00:00:00Z`).getTime()) /
      86_400_000 + 1;
  const missed = daysElapsed - completed;
  return { completed, total: 7, missed };
}

export function monthlyRate(logDates: string[], today: string): RateResult {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const prefix = today.slice(0, 7);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const completed = logDates.filter((d) => d.startsWith(prefix)).length;
  const dayOfMonth = Number(today.slice(8, 10));
  const missed = dayOfMonth - completed;
  return { completed, total: daysInMonth, missed };
}

export type HabitType = "build" | "break";

export interface GoalSpec {
  targetType: "streak" | "count";
  targetValue: number;
  periodStart: string | null;
  targetDate: string;
}

export type GoalStatus = "on_track" | "achieved" | "failed";

/** Inclusive calendar days from today to targetDate (min 0). */
export function daysAvailable(today: string, targetDate: string): number {
  const diff =
    (new Date(`${targetDate}T00:00:00Z`).getTime() -
      new Date(`${today}T00:00:00Z`).getTime()) /
    86_400_000;
  return Math.max(0, Math.floor(diff) + 1);
}

export interface GoalProgressResult {
  current: number;
  target: number;
  achieved: boolean;
  status: GoalStatus;
  neverRelapsed: boolean;
}

export function goalProgress(
  goal: GoalSpec,
  habitType: HabitType,
  logDates: string[],
  today: string,
): GoalProgressResult {
  if (goal.targetType === "streak") {
    let current: number;
    let neverRelapsed = false;
    if (habitType === "build") {
      current = buildStreak(logDates, today);
    } else {
      const lastRelapse = logDates.length > 0 ? logDates.slice().sort().at(-1)! : null;
      neverRelapsed = lastRelapse === null;
      current = cleanStreak(lastRelapse, today) ?? daysAvailable(goal.periodStart ?? today, today);
    }
    if (current >= goal.targetValue)
      return { current, target: goal.targetValue, achieved: true, status: "achieved", neverRelapsed };
    if (daysAvailable(today, goal.targetDate) < goal.targetValue - current)
      return { current, target: goal.targetValue, achieved: false, status: "failed", neverRelapsed };
    return { current, target: goal.targetValue, achieved: false, status: "on_track", neverRelapsed };
  }

  // count goal
  const start = goal.periodStart ?? "0000-01-01";
  const current = logDates.filter((d) => d >= start && d <= goal.targetDate).length;

  if (habitType === "break") {
    if (current > goal.targetValue)
      return { current, target: goal.targetValue, achieved: false, status: "failed", neverRelapsed: false };
    if (today >= goal.targetDate)
      return { current, target: goal.targetValue, achieved: true, status: "achieved", neverRelapsed: false };
    return { current, target: goal.targetValue, achieved: false, status: "on_track", neverRelapsed: false };
  }

  // build + count
  if (current >= goal.targetValue)
    return { current, target: goal.targetValue, achieved: true, status: "achieved", neverRelapsed: false };
  if (today >= goal.targetDate)
    return { current, target: goal.targetValue, achieved: false, status: "failed", neverRelapsed: false };
  if ((goal.targetValue - current) > daysAvailable(today, goal.targetDate))
    return { current, target: goal.targetValue, achieved: false, status: "failed", neverRelapsed: false };
  return { current, target: goal.targetValue, achieved: false, status: "on_track", neverRelapsed: false };
}
