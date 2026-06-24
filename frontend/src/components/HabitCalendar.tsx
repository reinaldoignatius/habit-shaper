import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { localToday } from "@/lib/today";

interface Props {
  habitId: number;
  habitType: "build" | "break";
  logDates: string[];
}

// ─── Pure calendar helpers ────────────────────────────────────────────────────

function ymd(d: Date) {
  return d.toISOString().slice(0, 10);
}

function prevMonth(m: { year: number; month: number }) {
  return m.month === 0 ? { year: m.year - 1, month: 11 } : { year: m.year, month: m.month - 1 };
}

function nextMonth(m: { year: number; month: number }) {
  return m.month === 11 ? { year: m.year + 1, month: 0 } : { year: m.year, month: m.month + 1 };
}

function buildGrid(year: number, month: number): { cells: (string | null)[]; monthLabel: string } {
  const first = new Date(Date.UTC(year, month, 1));
  const startDow = (first.getUTCDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(ymd(new Date(Date.UTC(year, month, d))));
  const monthLabel = first.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return { cells, monthLabel };
}

// ─── Logic ────────────────────────────────────────────────────────────────────

function useHabitCalendar(habitId: number, logDates: string[]) {
  const utils = trpc.useUtils();
  const [month, setMonth] = useState(() => {
    const parts = localToday().split("-").map(Number); // [YYYY, MM, DD]
    return { year: parts[0], month: parts[1] - 1 };   // month is 0-indexed
  });

  const toggle = trpc.habitLogs.toggle.useMutation({
    onSuccess: () => utils.habits.getById.invalidate({ id: habitId }),
  });

  const { cells, monthLabel } = buildGrid(month.year, month.month);
  const logged = new Set(logDates);
  const todayStr = localToday();

  return {
    cells,
    monthLabel,
    logged,
    todayStr,
    isPending: toggle.isPending,
    goToPrev: () => setMonth(prevMonth),
    goToNext: () => setMonth(nextMonth),
    toggleDate: (date: string) => toggle.mutate({ habitId, date }),
  };
}

// ─── UI ───────────────────────────────────────────────────────────────────────

export function HabitCalendar({ habitId, habitType, logDates }: Props) {
  const { cells, monthLabel, logged, todayStr, isPending, goToPrev, goToNext, toggleDate } =
    useHabitCalendar(habitId, logDates);

  const onColor = habitType === "build"
    ? "bg-[var(--habit-build)] text-white"
    : "bg-[var(--habit-break)] text-white";

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <Button variant="ghost" size="sm" onClick={goToPrev}>←</Button>
        <span className="font-medium">{monthLabel}</span>
        <Button variant="ghost" size="sm" onClick={goToNext}>→</Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground mb-1">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => <div key={d}>{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((date, i) =>
          date === null ? (
            <div key={i} />
          ) : (
            <button
              key={date}
              disabled={date > todayStr || isPending}
              onClick={() => toggleDate(date)}
              className={cn(
                "aspect-square rounded text-sm border border-border disabled:opacity-40",
                logged.has(date) ? onColor : "hover:bg-muted",
              )}
            >
              {Number(date.slice(8, 10))}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
