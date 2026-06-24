import { createFileRoute, Link } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { HabitCard } from "@/components/HabitCard";
import { DailyQuote } from "@/components/DailyQuote";
import { localToday } from "@/lib/today";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({ component: DashboardPage });

function Dashboard() {
  const today = localToday();
  const habits = trpc.habits.listTracked.useQuery({ today });

  const build = habits.data?.filter((h) => h.type === "build") ?? [];
  const breaks = habits.data?.filter((h) => h.type === "break") ?? [];

  return (
    <div className="space-y-8">
      <DailyQuote />
      {habits.isLoading && (
        <p className="text-muted-foreground">Loading…</p>
      )}
      {!habits.isLoading && habits.data?.length === 0 && (
        <div className="text-center space-y-3 mt-16">
          <p className="text-muted-foreground">No habits tracked on dashboard yet.</p>
          <Link to="/habits/new"><Button>Create your first habit</Button></Link>
        </div>
      )}
      {!habits.isLoading && build.length > 0 && (
        <section>
          <h2 className="font-heading text-2xl font-normal mb-3">Building</h2>
          <div className="space-y-3">
            {build.map((h) => (
              <HabitCard key={h.id} habit={h} today={today} loggedToday={h.loggedToday} />
            ))}
          </div>
        </section>
      )}
      {!habits.isLoading && breaks.length > 0 && (
        <section>
          <h2 className="font-heading text-2xl font-normal mb-3">Breaking</h2>
          <div className="space-y-3">
            {breaks.map((h) => (
              <HabitCard key={h.id} habit={h} today={today} loggedToday={h.loggedToday} />
            ))}
          </div>
        </section>
      )}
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
