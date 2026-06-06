import { useState } from "react";
import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { trpc } from "@/lib/trpc";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { ChevronsUpDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/goals/new")({
  validateSearch: (s: Record<string, unknown>): { habitId?: number } => ({
    habitId: s.habitId != null ? Number(s.habitId) : undefined,
  }),
  component: () => <ProtectedRoute><NewGoal /></ProtectedRoute>,
});

const schema = z.union([
  z.object({
    title: z.string().min(1, "Title is required").max(255),
    targetType: z.literal("streak"),
    targetValue: z.coerce.number().int().positive("Must be a positive integer"),
    targetDate: z.string().min(1, "Target date is required"),
    periodStart: z.string().optional(),
  }),
  z.object({
    title: z.string().min(1, "Title is required").max(255),
    targetType: z.literal("count"),
    targetValue: z.coerce.number().int().positive("Must be a positive integer"),
    targetDate: z.string().min(1, "Target date is required"),
    periodStart: z.string().min(1, "Period start is required for count goals"),
  }).refine(
    (data) => data.periodStart <= data.targetDate,
    { message: "Period start must be on or before target date", path: ["periodStart"] },
  ),
]);
type FormValues = z.infer<typeof schema>;

// ─── HabitCombobox ───────────────────────────────────────────────────────────

function HabitCombobox({
  habits,
  value,
  onChange,
}: {
  habits: { id: number; name: string }[];
  value: number | undefined;
  onChange: (id: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = habits.find((h) => h.id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" className="w-full justify-between font-normal">
          {selected ? selected.name : "Select a habit…"}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0">
        <Command>
          <CommandInput placeholder="Search habits…" />
          <CommandList>
            <CommandEmpty>No habit found.</CommandEmpty>
            <CommandGroup>
              {habits.map((h) => (
                <CommandItem
                  key={h.id}
                  value={h.name}
                  onSelect={() => { onChange(h.id); setOpen(false); }}
                >
                  <Check className={cn("mr-2 h-4 w-4", value === h.id ? "opacity-100" : "opacity-0")} />
                  {h.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

// ─── Logic ───────────────────────────────────────────────────────────────────

function useNewGoalForm() {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const search = useSearch({ from: "/goals/new" });
  const [habitId, setHabitId] = useState<number | undefined>(search.habitId);
  const habits = trpc.habits.listTracked.useQuery({});

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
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

  function onSubmit(data: FormValues) {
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
                {(habits.data ?? []).find((h) => h.id === fromHabitId)?.name ?? "Loading…"}
              </p>
            ) : (
              <>
                <HabitCombobox
                  habits={habits.data ?? []}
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
