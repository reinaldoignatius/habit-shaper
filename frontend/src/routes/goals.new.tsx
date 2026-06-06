import { useState } from "react";
import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { trpc } from "@/lib/trpc";
import { newGoalSchema, type NewGoalFormValues } from "@/lib/goalSchema";
import { localToday } from "@/lib/today";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { HabitCombobox } from "@/components/HabitCombobox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/goals/new")({
  validateSearch: (s: Record<string, unknown>): { habitId?: number } => ({
    habitId: s.habitId != null ? Number(s.habitId) : undefined,
  }),
  component: () => <ProtectedRoute><NewGoal /></ProtectedRoute>,
});


// ─── Logic ───────────────────────────────────────────────────────────────────

function useNewGoalForm() {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const search = useSearch({ from: "/goals/new" });
  const [habitId, setHabitId] = useState<number | undefined>(search.habitId);
  const habits = trpc.habits.list.useQuery({
    today: localToday(),
    pageSize: 500,
    sortBy: "name",
    sortDir: "asc",
  });

  const form = useForm<NewGoalFormValues>({
    resolver: zodResolver(newGoalSchema),
    defaultValues: { targetType: "streak", targetValue: 10 },
  });
  const targetType = form.watch("targetType");

  const fromHabitId = search.habitId;

  const create = trpc.goals.create.useMutation({
    onSuccess: () => {
      utils.goals.list.invalidate();
      if (habitId) utils.habits.getById.invalidate({ id: habitId });
      if (fromHabitId) {
        navigate({ to: "/habits/$habitId", params: { habitId: String(fromHabitId) } });
      } else {
        navigate({ to: "/goals" });
      }
    },
  });

  function onSubmit(data: NewGoalFormValues) {
    if (!habitId) return;
    create.mutate({
      habitId,
      ...data,
      periodStart: data.targetType === "count" ? data.periodStart : null,
    });
  }

  return { form, habits, habitId, setHabitId, targetType, create, onSubmit, fromHabitId };
}

// ─── UI ──────────────────────────────────────────────────────────────────────

function NewGoal() {
  const { form, habits, habitId, setHabitId, targetType, create, onSubmit, fromHabitId } = useNewGoalForm();

  return (
    <div className="max-w-md space-y-6">
      <h1 className="text-xl font-semibold">New goal</h1>
      <Form {...form}>
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          <FormItem>
            <FormLabel>Habit</FormLabel>
            {fromHabitId ? (
              <p className="text-sm py-2 px-3 rounded-lg border bg-muted text-muted-foreground">
                {(habits.data?.items ?? []).find((h) => h.id === fromHabitId)?.name ?? "Loading…"}
              </p>
            ) : (
              <>
                <HabitCombobox
                  habits={habits.data?.items ?? []}
                  value={habitId}
                  onChange={setHabitId}
                />
                {!habitId && <p className="text-xs text-muted-foreground mt-1">Required</p>}
              </>
            )}
          </FormItem>

          <FormField control={form.control} name="title" render={({ field }) => (
            <FormItem>
              <FormLabel>Title</FormLabel>
              <FormControl><Input placeholder="e.g. 30-day streak" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />

          <FormField control={form.control} name="targetType" render={({ field }) => (
            <FormItem>
              <FormLabel>Type</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                <SelectContent>
                  <SelectItem value="streak">Streak</SelectItem>
                  <SelectItem value="count">Count</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )} />

          <FormField control={form.control} name="targetValue" render={({ field }) => (
            <FormItem>
              <FormLabel>Target value</FormLabel>
              <FormControl><Input type="number" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />

          {targetType === "count" && (
            <FormField control={form.control} name="periodStart" render={({ field }) => (
              <FormItem>
                <FormLabel>Period start</FormLabel>
                <FormControl><Input type="date" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
          )}

          <FormField control={form.control} name="targetDate" render={({ field }) => (
            <FormItem>
              <FormLabel>Target date</FormLabel>
              <FormControl><Input type="date" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />

          {create.error && <p className="text-sm text-red-600">{create.error.message}</p>}
          <Button type="submit" disabled={create.isPending || !habitId}>Create goal</Button>
        </form>
      </Form>
    </div>
  );
}
