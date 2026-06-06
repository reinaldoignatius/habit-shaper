import { createFileRoute, useNavigate, useParams } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/goals/$goalId/edit")({ component: () => (
  <ProtectedRoute><EditGoal /></ProtectedRoute>
) });

const schema = z.object({
  title: z.string().min(1, "Title is required").max(255),
  targetValue: z.coerce.number().int().positive("Must be a positive integer"),
  targetDate: z.string().min(1, "Target date is required"),
  periodStart: z.string().optional(),
}).refine(
  (data) => !data.periodStart || data.periodStart <= data.targetDate,
  { message: "Period start must be on or before target date", path: ["periodStart"] },
);
type FormValues = z.infer<typeof schema>;

function asDate(d: unknown): string {
  return typeof d === "string" ? d.slice(0, 10) : new Date(d as string).toISOString().slice(0, 10);
}

function EditGoal() {
  const { goalId } = useParams({ from: "/goals/$goalId/edit" });
  const id = Number(goalId);
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const goalQuery = trpc.goals.getById.useQuery({ id });
  const goal = goalQuery.data;
  const form = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (goal)
      form.reset({
        title: goal.title,
        targetValue: goal.targetValue,
        targetDate: asDate(goal.targetDate),
        periodStart: goal.periodStart ? asDate(goal.periodStart) : undefined,
      });
  }, [goal]);

  const update = trpc.goals.update.useMutation({
    onSuccess: () => {
      utils.goals.list.invalidate();
      navigate({ to: "/goals" });
    },
  });
  const del = trpc.goals.delete.useMutation({
    onSuccess: () => {
      utils.goals.list.invalidate();
      navigate({ to: "/goals" });
    },
  });

  if (goalQuery.isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!goal) return <p>Not found.</p>;

  return (
    <div className="max-w-md space-y-6">
      <h1 className="text-xl font-semibold">Edit goal</h1>
      <Form {...form}>
        <form className="space-y-4" onSubmit={form.handleSubmit((data) =>
          update.mutate({ id, ...data, periodStart: data.periodStart ?? null })
        )}>
          <FormItem>
            <FormLabel>Habit</FormLabel>
            <p className="text-sm py-2 px-3 rounded-lg border bg-muted text-muted-foreground">
              {goal.habitName}
            </p>
          </FormItem>
          <FormField control={form.control} name="title" render={({ field }) => (
            <FormItem>
              <FormLabel>Title</FormLabel>
              <FormControl><Input {...field} /></FormControl>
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
          {goal.targetType === "count" && (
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
          {update.error && <p className="text-sm text-red-600">{update.error.message}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={update.isPending}>Save</Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="destructive">Delete</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete goal?</AlertDialogTitle>
                  <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => del.mutate({ id })}>Delete</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </form>
      </Form>
    </div>
  );
}
