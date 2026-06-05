import { createFileRoute, Link } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const Route = createFileRoute("/habits/")({ component: () => (
  <ProtectedRoute><HabitsList /></ProtectedRoute>
) });

function HabitsList() {
  const habits = trpc.habits.list.useQuery();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Habits</h1>
        <Link to="/habits/new"><Button size="sm">New habit</Button></Link>
      </div>
      {habits.data?.map((h) => (
        <Card key={h.id}>
          <CardContent className="flex items-center justify-between">
            <Link to="/habits/$habitId" params={{ habitId: String(h.id) }} className="font-medium hover:underline">
              {h.name} <span className="text-xs text-muted-foreground">({h.type})</span>
            </Link>
            <div className="text-sm text-muted-foreground">
              Streak {h.streak} · Week {h.weekly.completed}/7 · Month {h.monthly.completed}/{h.monthly.total}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
