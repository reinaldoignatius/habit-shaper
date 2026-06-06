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

export const Route = createFileRoute("/habits/$habitId_/edit")({ component: () => (
  <ProtectedRoute><EditHabit /></ProtectedRoute>
) });

const schema = z.object({ name: z.string().min(1, "Name is required").max(255) });
type FormValues = z.infer<typeof schema>;

function EditHabit() {
  const { habitId } = useParams({ from: "/habits/$habitId_/edit" });
  const id = Number(habitId);
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const habit = trpc.habits.getById.useQuery({ id });
  const form = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (habit.data) form.reset({ name: habit.data.name });
  }, [habit.data]);

  const update = trpc.habits.update.useMutation({
    onSuccess: () => {
      utils.habits.getById.invalidate({ id });
      utils.habits.listTracked.invalidate();
      utils.habits.list.invalidate();
      navigate({ to: "/habits/$habitId", params: { habitId } });
    },
  });
  const archive = trpc.habits.archive.useMutation({
    onSuccess: () => {
      utils.habits.listTracked.invalidate();
      utils.habits.list.invalidate();
      navigate({ to: "/habits" });
    },
  });

  return (
    <div className="max-w-md space-y-6">
      <h1 className="text-xl font-semibold">Edit habit</h1>
      <Form {...form}>
        <form className="space-y-4" onSubmit={form.handleSubmit((data) => update.mutate({ id, ...data }))}>
          <FormField control={form.control} name="name" render={({ field }) => (
            <FormItem>
              <FormLabel>Habit name</FormLabel>
              <FormControl><Input {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          {update.error && <p className="text-sm text-red-600">{update.error.message}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={update.isPending}>Save</Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="destructive">Archive</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Archive habit?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This habit will be removed from your dashboard. Your history is preserved.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => archive.mutate({ id })}>Archive</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </form>
      </Form>
    </div>
  );
}
