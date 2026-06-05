import { useState, useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/goals/")({ component: () => (
  <ProtectedRoute><GoalsList /></ProtectedRoute>
) });

function asDate(d: unknown): string {
  return typeof d === "string" ? d.slice(0, 10) : new Date(d as string).toISOString().slice(0, 10);
}

function GoalsList() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "streak" | "count">("all");
  const [sort, setSort] = useState<"date_asc" | "title_asc" | "value_desc">("date_asc");
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 10;

  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(0); }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => { setPage(0); }, [filter, sort]);

  const result = trpc.goals.list.useQuery({
    page,
    pageSize: PAGE_SIZE,
    search: search || undefined,
    filter,
    sort,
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
      <div className="flex flex-wrap gap-2">
        <Input
          placeholder="Search goals…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="max-w-xs"
        />
        <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
          <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="streak">Streak</SelectItem>
            <SelectItem value="count">Count</SelectItem>
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(v) => setSort(v as typeof sort)}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="date_asc">Target date ↑</SelectItem>
            <SelectItem value="title_asc">Title A→Z</SelectItem>
            <SelectItem value="value_desc">Target value ↓</SelectItem>
          </SelectContent>
        </Select>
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
