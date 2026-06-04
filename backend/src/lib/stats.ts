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
  return { completed, total: 7, missed: 7 - completed };
}

export function monthlyRate(logDates: string[], today: string): RateResult {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)); // 1-12
  const prefix = today.slice(0, 7); // YYYY-MM
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const completed = logDates.filter((d) => d.startsWith(prefix)).length;
  return { completed, total: daysInMonth, missed: daysInMonth - completed };
}
