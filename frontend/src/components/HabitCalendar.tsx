import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Props {
  habitId: number;
  habitType: "build" | "break";
  logDates: string[];
}

function ymd(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function HabitCalendar({ habitId, habitType, logDates }: Props) {
  const utils = trpc.useUtils();
  const [month, setMonth] = useState(() => {
    const n = new Date();
    return { year: n.getUTCFullYear(), month: n.getUTCMonth() };
  });
  const logged = new Set(logDates);
  const toggle = trpc.habitLogs.toggle.useMutation({
    onSuccess: () => utils.habits.getById.invalidate({ id: habitId }),
  });

  const first = new Date(Date.UTC(month.year, month.month, 1));
  const startDow = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(month.year, month.month + 1, 0)).getUTCDate();
  const todayStr = ymd(new Date());
  const cells: (string | null)[] = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(ymd(new Date(Date.UTC(month.year, month.month, d))));

  const monthLabel = first.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const onColor = habitType === "build" ? "bg-green-600 text-white" : "bg-red-600 text-white";

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <Button variant="ghost" size="sm" onClick={() => setMonth((m) => prevMonth(m))}>←</Button>
        <span className="font-medium">{monthLabel}</span>
        <Button variant="ghost" size="sm" onClick={() => setMonth((m) => nextMonth(m))}>→</Button>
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
              disabled={date > todayStr || toggle.isPending}
              onClick={() => toggle.mutate({ habitId, date })}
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

function prevMonth(m: { year: number; month: number }) {
  return m.month === 0 ? { year: m.year - 1, month: 11 } : { year: m.year, month: m.month - 1 };
}
function nextMonth(m: { year: number; month: number }) {
  return m.month === 11 ? { year: m.year + 1, month: 0 } : { year: m.year, month: m.month + 1 };
}
