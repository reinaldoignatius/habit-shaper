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

/** Count consecutive relapse-free days ending today, bounded by createdAt (inclusive). */
export function cleanStreak(
  relapseDates: string[],
  today: string,
  createdAt: string,
): number {
  const set = new Set(relapseDates);
  let streak = 0;
  let cursor = today;
  while (cursor >= createdAt && !set.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}
