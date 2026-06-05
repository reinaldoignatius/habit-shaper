import { createFileRoute } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { HabitCard } from "@/components/HabitCard";

export const Route = createFileRoute("/")({ component: DashboardPage });

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function Dashboard() {
  const today = todayStr();
  const habits = trpc.habits.list.useQuery();

  if (habits.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!habits.data || habits.data.length === 0)
    return <p className="text-muted-foreground">No habits yet. Create one under Habits.</p>;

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
