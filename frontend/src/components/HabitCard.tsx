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
    streak: number;
  };
  today: string;
  loggedToday: boolean;
}

export function HabitCard({ habit, today, loggedToday }: Props) {
  const utils = trpc.useUtils();
  const toggle = trpc.habitLogs.toggle.useMutation({
    onSuccess: () => {
      utils.habits.list.invalidate();
      utils.habits.getById.invalidate({ id: habit.id });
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
          <p className="text-sm text-muted-foreground">
            {habit.streak} {streakLabel}
          </p>
        </div>
        <Button
          variant={loggedToday ? "outline" : "default"}
          size="sm"
          disabled={toggle.isPending}
          onClick={() => toggle.mutate({ habitId: habit.id, date: today })}
        >
          {actionLabel}
        </Button>
      </CardContent>
    </Card>
  );
}
