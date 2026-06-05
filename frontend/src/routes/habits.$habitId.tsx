import { useState } from "react";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { localToday } from "@/lib/today";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { HabitCalendar } from "@/components/HabitCalendar";
import { GoalProgress } from "@/components/GoalProgress";

export const Route = createFileRoute("/habits/$habitId")({
  component: () => <ProtectedRoute><HabitDetail /></ProtectedRoute>,
});

function asDate(d: unknown): string {
  return typeof d === "string" ? d.slice(0, 10) : new Date(d as string).toISOString().slice(0, 10);
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded border p-3 text-center">
      <p className="text-2xl font-semibold">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

// ─── Logic ────────────────────────────────────────────────────────────────────

function useHabitDetail(id: number) {
  const today = localToday();
  const utils = trpc.useUtils();
  const habitQuery = trpc.habits.getById.useQuery({ id, today });
  const [showAll, setShowAll] = useState(false);

  const retrack = trpc.habits.retrack.useMutation({
    onSuccess: () => {
      utils.habits.getById.invalidate({ id });
      utils.habits.listTracked.invalidate();
      utils.habits.list.invalidate();
    },
  });

  const h = habitQuery.data;

  // Active: period is current, not already resolved
  const activeGoals = h
    ? h.goals.filter((g: any) => {
        if (g.achievedAt || g.progress.status === "failed") return false;
        const td = asDate(g.targetDate);
        if (td < today) return false;
        if (g.targetType === "count" && g.periodStart && asDate(g.periodStart) > today) return false;
        return true;
      })
    : [];

  // Past/inactive: everything that doesn't qualify as active
  const pastGoals = h
    ? h.goals.filter((g: any) => {
        if (g.achievedAt || g.progress.status === "failed") return true;
        const td = asDate(g.targetDate);
        if (td < today) return true;
        if (g.targetType === "count" && g.periodStart && asDate(g.periodStart) > today) return true;
        return false;
      })
    : [];

  return {
    isLoading: habitQuery.isLoading,
    h,
    today,
    showAll,
    toggleShowAll: () => setShowAll((v) => !v),
    activeGoals,
    pastGoals,
    visibleGoals: showAll ? (h?.goals ?? []) : activeGoals,
    retrack,
  };
}

// ─── UI ───────────────────────────────────────────────────────────────────────

type DetailState = ReturnType<typeof useHabitDetail>;

function HabitDetailView(props: DetailState & { h: NonNullable<DetailState["h"]> }) {
  const { h, showAll, toggleShowAll, activeGoals, pastGoals, visibleGoals, retrack } = props;
  const { habitId } = useParams({ from: "/habits/$habitId" });

  const streakLabel = h.type === "build" ? "day streak" : "days clean";
  const weekDisplay = h.type === "break" ? `${7 - h.weekly.completed}/7` : `${h.weekly.completed}/7`;
  const weekSub = h.type === "break" ? `${h.weekly.completed} relapsed` : `${h.weekly.missed} missed`;
  const monthDisplay = h.type === "break"
    ? `${h.monthly.total - h.monthly.completed}/${h.monthly.total}`
    : `${h.monthly.completed}/${h.monthly.total}`;
  const monthSub = h.type === "break" ? `${h.monthly.completed} relapsed` : `${h.monthly.missed} missed`;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">{h.name}</h1>
          <p className="text-sm text-muted-foreground">{h.type} habit</p>
        </div>
        <div className="flex gap-2">
          {h.untrackedAt && (
            <Button variant="default" size="sm" disabled={retrack.isPending}
              onClick={() => retrack.mutate({ id: h.id })}>
              Track
            </Button>
          )}
          <Link to="/habits/$habitId/edit" params={{ habitId }}>
            <Button variant="outline" size="sm">Edit</Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label={streakLabel} value={h.streak} />
        <Stat label="This week" value={weekDisplay} sub={weekSub} />
        <Stat label="This month" value={monthDisplay} sub={monthSub} />
      </div>

      <Card>
        <CardHeader><CardTitle>Calendar</CardTitle></CardHeader>
        <CardContent>
          <HabitCalendar habitId={h.id} habitType={h.type} logDates={h.logDates.map(asDate)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Goals</CardTitle>
          <div className="flex items-center gap-2">
            {pastGoals.length > 0 && (
              <Button variant="ghost" size="sm" onClick={toggleShowAll}>
                {showAll ? "Hide past" : `Show all (${pastGoals.length})`}
              </Button>
            )}
            <Link to="/goals/new" search={{ habitId: h.id }}>
              <Button size="sm" variant="outline">Add goal</Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {visibleGoals.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {activeGoals.length === 0 && pastGoals.length > 0
                ? "No active goals."
                : "No goals yet."}
            </p>
          )}
          {visibleGoals.map((g: any) => (
            <GoalProgress
              key={g.id}
              title={g.title}
              current={g.progress.current}
              target={g.progress.target}
              status={g.progress.status}
              achieved={g.progress.achieved}
              targetDate={asDate(g.targetDate)}
              periodStart={g.periodStart ? asDate(g.periodStart) : undefined}
            />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Route component ─────────────────────────────────────────────────────────

function HabitDetail() {
  const { habitId } = useParams({ from: "/habits/$habitId" });
  const id = Number(habitId);
  const state = useHabitDetail(id);
  if (state.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!state.h) return <p>Not found.</p>;
  return <HabitDetailView {...state} h={state.h} />;
}
