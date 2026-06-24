import { trpc } from "@/lib/trpc";

export function DailyQuote() {
  const { data, isLoading } = trpc.quotes.getDaily.useQuery();

  if (isLoading) {
    return (
      <div className="border-b border-border pb-8 mb-8 space-y-3">
        <div className="h-7 bg-muted rounded w-3/4 animate-pulse" />
        <div className="h-7 bg-muted rounded w-1/2 animate-pulse" />
        <div className="h-4 bg-muted rounded w-1/4 animate-pulse mt-3" />
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="border-b border-border pb-8 mb-8">
      <p className="font-heading text-2xl font-normal italic text-foreground leading-snug">
        "{data.text}"
      </p>
      <p className="text-sm text-muted-foreground tracking-widest uppercase mt-3">
        — {data.author}
      </p>
    </div>
  );
}
