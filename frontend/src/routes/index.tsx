import { createFileRoute, Link } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { HabitCard } from "@/components/HabitCard";
import { localToday } from "@/lib/today";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({ component: DashboardPage });

function Dashboard() {
  const today = localToday();
  const habits = trpc.habits.list.useQuery({ today });

  if (habits.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!habits.data || habits.data.length === 0)
    return (
      <div className="text-center space-y-3 mt-16">
        <p className="text-muted-foreground">No habits tracked on dashboard yet.</p>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <Link to={"/habits/new" as any}><Button>Create your first habit</Button></Link>
      </div>
    );

  const build = habits.data.filter((h) => h.type === "build");
  const breaks = habits.data.filter((h) => h.type === "break");

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-semibold mb-3">Building</h2>
        <div className="space-y-3">
          {build.map((h) => (
            <HabitCard key={h.id} habit={h} today={today} loggedToday={h.loggedToday} />
          ))}
        </div>
      </section>
      <section>
        <h2 className="text-lg font-semibold mb-3">Breaking</h2>
        <div className="space-y-3">
          {breaks.map((h) => (
            <HabitCard key={h.id} habit={h} today={today} loggedToday={h.loggedToday} />
          ))}
        </div>
      </section>
    </div>
  );
}

function DashboardPage() {
  return (
    <ProtectedRoute>
      <Dashboard />
    </ProtectedRoute>
  );
}
