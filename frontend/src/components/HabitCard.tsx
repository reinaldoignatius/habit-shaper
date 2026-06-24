import { Link } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface Props {
  habit: {
    id: number;
    name: string;
    type: "build" | "break";
    streak: number | null;
    weekly: { completed: number; total: number; missed: number };
    monthly: { completed: number; total: number; missed: number };
  };
  today: string;
  loggedToday: boolean;
}

export function HabitCard({ habit, today, loggedToday }: Props) {
  const utils = trpc.useUtils();
  const toggle = trpc.habitLogs.toggle.useMutation({
    onSuccess: () => {
      utils.habits.listTracked.invalidate();
      utils.habits.list.invalidate();
      utils.habits.getById.invalidate({ id: habit.id });
    },
  });
  const untrack = trpc.habits.untrack.useMutation({
    onSuccess: () => {
      utils.habits.listTracked.invalidate();
      utils.habits.list.invalidate();
    },
  });

  const streakLabel = habit.type === "build" ? "day streak" : "days clean";
  const actionLabel =
    habit.type === "build"
      ? loggedToday ? "Completed ✓" : "Mark complete"
      : loggedToday ? "Relapsed today" : "Mark relapse";

  const borderAccent =
    habit.type === "build"
      ? "border-l-[3px] border-l-[var(--habit-build)]"
      : "border-l-[3px] border-l-[var(--habit-break)]";

  // Button styling: build uses green, break uses red
  const actionButtonClass =
    habit.type === "build"
      ? loggedToday
        ? "border border-[var(--habit-build)] text-[var(--habit-build)] bg-transparent hover:bg-[oklch(0.57_0.09_152/0.08)]"
        : "bg-[var(--habit-build)] text-white hover:bg-[oklch(0.52_0.09_152)]"
      : loggedToday
        ? "border border-[var(--habit-break)] text-[var(--habit-break)] bg-transparent hover:bg-[oklch(0.50_0.10_22/0.08)]"
        : "bg-[var(--habit-break)] text-white hover:bg-[oklch(0.45_0.10_22)]";

  return (
    <Card className={borderAccent}>
      <CardContent className="flex items-center justify-between py-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link
              to="/habits/$habitId"
              params={{ habitId: String(habit.id) }}
              className="font-medium hover:underline"
            >
              {habit.name}
            </Link>
            <Badge variant={habit.type === "build" ? "habit-build" : "habit-break"}>
              {habit.type}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {habit.type === "break" && habit.streak === null
              ? "No relapses"
              : <><span className="font-medium text-foreground">{habit.streak}</span> {streakLabel}</>
            } · {habit.weekly.completed}/7 this week · {habit.monthly.completed}/{habit.monthly.total} this month
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            disabled={untrack.isPending}
            onClick={() => untrack.mutate({ id: habit.id })}
          >
            Untrack
          </Button>
          <button
            className={`inline-flex items-center justify-center rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${actionButtonClass}`}
            disabled={toggle.isPending}
            onClick={() => toggle.mutate({ habitId: habit.id, date: today })}
          >
            {actionLabel}
          </button>
        </div>
      </CardContent>
    </Card>
  );
}
