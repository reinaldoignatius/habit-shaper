import { useState, useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { localToday } from "@/lib/today";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/habits/")({ component: () => (
  <ProtectedRoute><HabitsList /></ProtectedRoute>
) });

function HabitsList() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "build" | "break">("all");
  const [sortBy, setSortBy] = useState<"date" | "name">("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 10;

  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(0); }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => { setPage(0); }, [filter, sortBy, sortDir]);

  const result = trpc.habits.list.useQuery({
    today: localToday(),
    page,
    pageSize: PAGE_SIZE,
    search: search || undefined,
    filter,
    sortBy,
    sortDir,
  });

  const items = result.data?.items ?? [];
  const total = result.data?.total ?? 0;
  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="font-heading text-4xl font-normal">Habits</h1>
        <Link to="/habits/new"><Button size="sm">New habit</Button></Link>
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        <Input
          placeholder="Search habits…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="max-w-xs"
        />
        <div className="flex items-center gap-1">
          <span className="text-sm text-muted-foreground">Type</span>
          <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="build">Build</SelectItem>
              <SelectItem value="break">Break</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-sm text-muted-foreground">Sort</span>
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="date">Date</SelectItem>
              <SelectItem value="name">Name</SelectItem>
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
      {items.map((h) => (
        <Card key={h.id}>
          <CardContent className="flex items-center justify-between">
            <Link to="/habits/$habitId" params={{ habitId: String(h.id) }} className="font-medium hover:underline">
              {h.name} <span className="text-xs text-muted-foreground">({h.type})</span>
              {h.untrackedAt && <span className="text-xs text-muted-foreground ml-1">(untracked)</span>}
            </Link>
            <div className="text-sm text-muted-foreground">
              Streak {h.streak} · Week {h.weekly.completed}/7 · Month {h.monthly.completed}/{h.monthly.total}
            </div>
          </CardContent>
        </Card>
      ))}
      {items.length === 0 && !result.isLoading && (
        <p className="text-muted-foreground">No habits found.</p>
      )}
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
