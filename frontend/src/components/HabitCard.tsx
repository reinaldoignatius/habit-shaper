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

  return (
    <Card>
      <CardContent className="flex items-center justify-between py-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link to="/habits/$habitId" params={{ habitId: String(habit.id) }} className="font-medium hover:underline">
              {habit.name}
            </Link>
            <Badge variant={habit.type === "build" ? "default" : "destructive"}>{habit.type}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {habit.type === "break" && habit.streak === null
              ? "No relapses"
              : `${habit.streak} ${streakLabel}`
            } · {habit.weekly.completed}/7 this week · {habit.monthly.completed}/{habit.monthly.total} this month
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={untrack.isPending}
            onClick={() => untrack.mutate({ id: habit.id })}
          >
            Untrack
          </Button>
          <Button
            variant={loggedToday ? "outline" : "default"}
            size="sm"
            disabled={toggle.isPending}
            onClick={() => toggle.mutate({ habitId: habit.id, date: today })}
          >
            {actionLabel}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
