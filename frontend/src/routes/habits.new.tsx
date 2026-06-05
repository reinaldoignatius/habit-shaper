import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/habits/new")({ component: () => (
  <ProtectedRoute><NewHabit /></ProtectedRoute>
) });

const schema = z.object({ name: z.string().min(1, "Name is required").max(255) });
type FormValues = z.infer<typeof schema>;

function NewHabit() {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const [type, setType] = useState<"build" | "break">("build");
  const form = useForm<FormValues>({ resolver: zodResolver(schema) });
  const create = trpc.habits.create.useMutation({
    onSuccess: () => {
      utils.habits.list.invalidate();
      navigate({ to: "/habits" });
    },
  });

  return (
    <div className="max-w-md space-y-6">
      <h1 className="text-xl font-semibold">New habit</h1>
      <Form {...form}>
        <form className="space-y-4" onSubmit={form.handleSubmit((data) => create.mutate({ ...data, type }))}>
          <FormField control={form.control} name="name" render={({ field }) => (
            <FormItem>
              <FormLabel>Habit name</FormLabel>
              <FormControl><Input placeholder="e.g. Meditate" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormItem>
            <FormLabel>Type</FormLabel>
            <div className="flex gap-2 mt-1">
              <Button type="button" variant={type === "build" ? "default" : "outline"} onClick={() => setType("build")}>Build</Button>
              <Button type="button" variant={type === "break" ? "default" : "outline"} onClick={() => setType("break")}>Break</Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Currently: <Badge variant={type === "build" ? "default" : "destructive"}>{type}</Badge>
            </p>
          </FormItem>
          {create.error && <p className="text-sm text-red-600">{create.error.message}</p>}
          <Button type="submit" disabled={create.isPending}>Create</Button>
        </form>
      </Form>
    </div>
  );
}
