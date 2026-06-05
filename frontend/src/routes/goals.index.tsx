import { createFileRoute, Link } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const Route = createFileRoute("/goals/")({ component: () => (
  <ProtectedRoute><GoalsList /></ProtectedRoute>
) });

function asDate(d: unknown): string {
  return typeof d === "string" ? d.slice(0, 10) : new Date(d as string).toISOString().slice(0, 10);
}

function GoalsList() {
  const goals = trpc.goals.list.useQuery();
  const habits = trpc.habits.list.useQuery();
  const habitName = (id: number) => habits.data?.find((h) => h.id === id)?.name ?? `Habit #${id}`;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Goals</h1>
        <Link to="/goals/new"><Button size="sm">New goal</Button></Link>
      </div>
      {goals.data?.length === 0 && <p className="text-muted-foreground">No goals yet.</p>}
      {goals.data?.map((g) => (
        <Card key={g.id}>
          <CardContent className="flex items-center justify-between">
            <div>
              <div className="font-medium">{g.title}</div>
              <div className="text-sm text-muted-foreground">
                {habitName(g.habitId)} · {g.targetType} {g.targetValue} · by {asDate(g.targetDate)}
              </div>
            </div>
            <Link to="/goals/$goalId/edit" params={{ goalId: String(g.id) }}>
              <Button variant="outline" size="sm">Edit</Button>
            </Link>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
