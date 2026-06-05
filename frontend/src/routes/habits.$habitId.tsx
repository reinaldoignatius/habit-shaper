import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { HabitCalendar } from "@/components/HabitCalendar";
import { GoalProgress } from "@/components/GoalProgress";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/habits/$habitId")({ component: () => (
  <ProtectedRoute><HabitDetail /></ProtectedRoute>
) });

function asDate(d: unknown): string {
  return typeof d === "string" ? d.slice(0, 10) : new Date(d as string).toISOString().slice(0, 10);
}

function HabitDetail() {
  const { habitId } = useParams({ from: "/habits/$habitId" });
  const id = Number(habitId);
  const habit = trpc.habits.getById.useQuery({ id });

  if (habit.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!habit.data) return <p>Not found.</p>;
  const h = habit.data;
  const streakLabel = h.type === "build" ? "day streak" : "days clean";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">{h.name}</h1>
          <p className="text-sm text-muted-foreground">{h.type} habit</p>
        </div>
        <Link to="/habits/$habitId/edit" params={{ habitId }}>
          <Button variant="outline" size="sm">Edit</Button>
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label={streakLabel} value={h.streak} />
        <Stat label="This week" value={`${h.weekly.completed}/7`} sub={`${h.weekly.missed} missed`} />
        <Stat label="This month" value={`${h.monthly.completed}/${h.monthly.total}`} sub={`${h.monthly.missed} missed`} />
      </div>

      <Card>
        <CardHeader><CardTitle>Calendar</CardTitle></CardHeader>
        <CardContent>
          <HabitCalendar habitId={id} habitType={h.type} logDates={h.logDates.map(asDate)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Goals</CardTitle>
          <Link to="/goals/new" search={{ habitId: id }}><Button size="sm" variant="outline">Add goal</Button></Link>
        </CardHeader>
        <CardContent className="space-y-4">
          {h.goals.length === 0 && <p className="text-sm text-muted-foreground">No goals yet.</p>}
          {h.goals.map((g) => (
            <GoalProgress
              key={g.id}
              title={g.title}
              current={g.progress.current}
              target={g.progress.target}
              achieved={g.progress.achieved}
              targetDate={asDate(g.targetDate)}
            />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <Card>
      <CardContent className="text-center">
        <div className="text-2xl font-bold">{value}</div>
        <div className="text-xs text-muted-foreground">{label}</div>
        {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
      </CardContent>
    </Card>
  );
}
