import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { ChevronsUpDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";

export function HabitCombobox({
  habits,
  value,
  onChange,
  clearable = false,
}: {
  habits: { id: number; name: string }[];
  value: number | undefined;
  onChange: (id: number | undefined) => void;
  clearable?: boolean;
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
              {clearable && (
                <CommandItem value="__all__" onSelect={() => { onChange(undefined); setOpen(false); }}>
                  <Check className={cn("mr-2 h-4 w-4", value === undefined ? "opacity-100" : "opacity-0")} />
                  All habits
                </CommandItem>
              )}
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
