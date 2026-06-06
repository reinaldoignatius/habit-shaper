import { useState, useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { localToday } from "@/lib/today";
import { HabitCombobox } from "@/components/HabitCombobox";

export const Route = createFileRoute("/goals/")({ component: () => (
  <ProtectedRoute><GoalsList /></ProtectedRoute>
) });

function asDate(d: unknown): string {
  return typeof d === "string" ? d.slice(0, 10) : new Date(d as string).toISOString().slice(0, 10);
}

function GoalsList() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "upcoming" | "past">("all");
  const [type, setType] = useState<"all" | "streak" | "count">("all");
  const [sortBy, setSortBy] = useState<"date" | "title" | "value">("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 10;

  const today = localToday();
  const [habitId, setHabitId] = useState<number | undefined>(undefined);

  const allHabits = trpc.habits.list.useQuery({
    today,
    page: 0,
    pageSize: 200,
    sortBy: "name",
    sortDir: "asc",
  });

  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(0); }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => { setPage(0); }, [status, type, sortBy, sortDir, habitId]);

  const result = trpc.goals.list.useQuery({
    today,
    page,
    pageSize: PAGE_SIZE,
    search: search || undefined,
    status,
    type,
    sortBy,
    sortDir,
    habitId,
  });

  const items = result.data?.items ?? [];
  const total = result.data?.total ?? 0;
  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Goals</h1>
        <Link to="/goals/new"><Button size="sm">New goal</Button></Link>
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        <Input
          placeholder="Search goals…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="max-w-xs"
        />
        <div className="flex items-center gap-1">
          <span className="text-sm text-muted-foreground">Status</span>
          <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="upcoming">Upcoming</SelectItem>
              <SelectItem value="past">Past</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-sm text-muted-foreground">Type</span>
          <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="streak">Streak</SelectItem>
              <SelectItem value="count">Count</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-sm text-muted-foreground">Habit</span>
          <div className="w-40">
            <HabitCombobox
              habits={allHabits.data?.items ?? []}
              value={habitId}
              onChange={(id) => { setHabitId(id); setPage(0); }}
              clearable
            />
          </div>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-sm text-muted-foreground">Sort</span>
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="date">Date</SelectItem>
              <SelectItem value="title">Title</SelectItem>
              <SelectItem value="value">Value</SelectItem>
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSortDir((d) => d === "asc" ? "desc" : "asc")}
          >
            {sortDir === "asc" ? "↑" : "↓"}
          </Button>
        </div>
      </div>
      {result.isLoading && <p className="text-muted-foreground">Loading…</p>}
      {items.length === 0 && !result.isLoading && <p className="text-muted-foreground">No goals found.</p>}
      {items.map((g) => (
        <Card key={g.id}>
          <CardContent className="flex items-center justify-between">
            <div>
              <div className="font-medium">{g.title}</div>
              <div className="text-sm text-muted-foreground">
                {g.targetType} {g.targetValue}
                {g.periodStart
                  ? ` · ${asDate(g.periodStart)} → ${asDate(g.targetDate)}`
                  : ` · by ${asDate(g.targetDate)}`}
              </div>
              {g.progress.achieved ? (
                <div className="text-xs text-green-600">
                  {g.achievedAt ? `Achieved · ${asDate(g.achievedAt)}` : "Achieved"}
                </div>
              ) : g.progress.neverRelapsed ? (
                <div className="text-xs text-muted-foreground">No relapses</div>
              ) : (
                <div className="text-xs text-muted-foreground">
                  {g.progress.current}/{g.progress.target}
                </div>
              )}
            </div>
            <Link to="/goals/$goalId/edit" params={{ goalId: String(g.id) }}>
              <Button variant="outline" size="sm">Edit</Button>
            </Link>
          </CardContent>
        </Card>
      ))}
      {totalPages > 1 && (
        <div className="flex items-center gap-2 justify-end">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Prev</Button>
          <span className="text-sm text-muted-foreground">{page + 1}/{totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
